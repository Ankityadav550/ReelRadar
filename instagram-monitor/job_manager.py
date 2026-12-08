import os
import queue
import threading
import time
from typing import Any, Dict, List, Optional, Set

from collector import collect_account
from database import (
    create_collection_job,
    finish_collection_job,
    get_account,
    get_accounts,
    get_active_collection_job_for_account,
    mark_collection_job_started,
    reconcile_interrupted_collection_jobs,
    update_account_collection_result,
)

LOCK_FILE_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".scheduler.lock")


class SchedulerSingletonLock:
    """Cross-process non-blocking file lock to prevent duplicate APScheduler instances."""

    def __init__(self, path: str = LOCK_FILE_PATH):
        self.path = path
        self._fp = None

    def acquire(self) -> bool:
        try:
            self._fp = open(self.path, "a+")
            if os.name == "nt":
                import msvcrt

                self._fp.seek(0)
                msvcrt.locking(self._fp.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl

                fcntl.flock(self._fp.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
            self._fp.seek(0)
            self._fp.truncate()
            self._fp.write(str(os.getpid()))
            self._fp.flush()
            return True
        except Exception:
            if self._fp:
                try:
                    self._fp.close()
                except Exception:
                    pass
                self._fp = None
            return False

    def release(self):
        if not self._fp:
            return
        try:
            if os.name == "nt":
                import msvcrt

                self._fp.seek(0)
                msvcrt.locking(self._fp.fileno(), msvcrt.LK_UNLCK, 1)
            else:
                import fcntl

                fcntl.flock(self._fp.fileno(), fcntl.LOCK_UN)
        except Exception:
            pass
        try:
            self._fp.close()
        except Exception:
            pass
        self._fp = None


class CollectionJobManager:
    """Sequential, duplicate-safe background worker for Instagram Reel collection jobs."""

    def __init__(
        self,
        delay_between_jobs: float = 1.5,
        retry_delay: float = 2.5,
        max_attempts: int = 2,
    ):
        self.delay_between_jobs = delay_between_jobs
        self.retry_delay = retry_delay
        self.max_attempts = max_attempts
        self._queue: "queue.Queue[Optional[tuple]]" = queue.Queue()
        self._lock = threading.Lock()
        self._inflight_usernames: Set[str] = set()
        self._worker_thread: Optional[threading.Thread] = None
        self._stop_event = threading.Event()
        self._reconciled = False

    def start_worker(self):
        with self._lock:
            if not self._reconciled:
                reconcile_interrupted_collection_jobs()
                self._reconciled = True

            if self._worker_thread and self._worker_thread.is_alive():
                return

            self._stop_event.clear()
            self._worker_thread = threading.Thread(
                target=self._worker_loop,
                name="reelradar-collection-worker",
                daemon=True,
            )
            self._worker_thread.start()

    def stop_worker(self, timeout: float = 2.0):
        self._stop_event.set()
        if self._worker_thread and self._worker_thread.is_alive():
            self._queue.put(None)
            self._worker_thread.join(timeout=timeout)

    @property
    def is_worker_running(self) -> bool:
        return bool(self._worker_thread and self._worker_thread.is_alive())

    def enqueue_account(
        self,
        username: str,
        trigger_type: str = "manual",
        max_videos: int = 15,
    ) -> Dict[str, Any]:
        clean = username.strip().lstrip("@").lower()
        self.start_worker()

        with self._lock:
            existing_job = get_active_collection_job_for_account(clean)
            if clean in self._inflight_usernames or existing_job is not None:
                return {
                    "status": "already_running",
                    "queued": False,
                    "username": clean,
                    "job": existing_job,
                    "message": f"Collection is already queued or running for @{clean}.",
                }

            job = create_collection_job(clean, trigger_type=trigger_type)
            self._inflight_usernames.add(clean)
            self._queue.put((job["id"], clean, max_videos))

            return {
                "status": "queued",
                "queued": True,
                "username": clean,
                "job": job,
                "message": f"Collection queued for @{clean}.",
            }

    def cancel_queued_for_account(self, username: str):
        clean = username.strip().lstrip("@").lower()
        with self._lock:
            self._inflight_usernames.discard(clean)

    def enqueue_all_active(
        self,
        trigger_type: str = "collect_all",
        max_videos: int = 15,
    ) -> Dict[str, Any]:
        accounts = get_accounts()
        active_accounts = [a for a in accounts if a.get("active", 1)]

        if not active_accounts:
            return {
                "status": "no_active_accounts",
                "queued_count": 0,
                "skipped_count": 0,
                "queued_accounts": [],
                "skipped_accounts": [],
                "jobs": [],
                "message": "No active Instagram accounts to collect.",
            }

        queued_accounts: List[str] = []
        skipped_accounts: List[str] = []
        jobs: List[Dict[str, Any]] = []

        for acc in active_accounts:
            res = self.enqueue_account(
                acc["username"],
                trigger_type=trigger_type,
                max_videos=max_videos,
            )
            if res["queued"]:
                queued_accounts.append(acc["username"])
                if res.get("job"):
                    jobs.append(res["job"])
            else:
                skipped_accounts.append(acc["username"])

        if not queued_accounts:
            return {
                "status": "already_running",
                "queued_count": 0,
                "skipped_count": len(skipped_accounts),
                "queued_accounts": [],
                "skipped_accounts": skipped_accounts,
                "jobs": [],
                "message": "All active accounts are already queued or collecting.",
            }

        return {
            "status": "queued",
            "queued_count": len(queued_accounts),
            "skipped_count": len(skipped_accounts),
            "queued_accounts": queued_accounts,
            "skipped_accounts": skipped_accounts,
            "jobs": jobs,
            "message": f"Queued {len(queued_accounts)} active account(s) for collection.",
        }

    def _run_job(self, job_id: int, username: str, max_videos: int):
        # Skip gracefully if account was deleted while queued
        account = get_account(username)
        if not account:
            return

        attempt = 0
        result: Dict[str, Any] = {
            "status": "failed",
            "collected": 0,
            "new_reels": 0,
            "error": "Collection did not execute.",
            "retryable": False,
        }

        while attempt < self.max_attempts:
            if not get_account(username):
                return
            attempt += 1
            mark_collection_job_started(job_id, attempts=attempt)
            result = collect_account(
                username,
                max_videos=max_videos,
                update_account=False,
            )
            if not result.get("retryable") or attempt >= self.max_attempts:
                break
            if self._stop_event.wait(self.retry_delay):
                break

        # Do not write stats back if account was deleted mid-collection
        if not get_account(username):
            return

        final_status = result.get("status", "failed")
        collected = result.get("collected", 0)
        new_reels = result.get("new_reels", 0)
        error_msg = result.get("error")

        update_account_collection_result(
            username,
            status=final_status,
            error=error_msg,
            reels_collected=collected,
            new_reels_count=new_reels,
        )
        finish_collection_job(
            job_id,
            status=final_status,
            reels_collected=collected,
            new_reels_count=new_reels,
            error_message=error_msg,
            attempts=attempt,
        )

    def _worker_loop(self):
        while not self._stop_event.is_set():
            try:
                item = self._queue.get(timeout=0.5)
            except queue.Empty:
                continue

            if item is None:
                self._queue.task_done()
                break

            job_id, username, max_videos = item
            try:
                self._run_job(job_id, username, max_videos)
            except Exception as exc:
                update_account_collection_result(
                    username,
                    status="failed",
                    error=str(exc),
                    reels_collected=0,
                    new_reels_count=0,
                )
                finish_collection_job(
                    job_id,
                    status="failed",
                    error_message=str(exc),
                    attempts=1,
                )
            finally:
                with self._lock:
                    self._inflight_usernames.discard(username)
                self._queue.task_done()

            # Polite spacing between consecutive queued profiles
            if not self._queue.empty() and self.delay_between_jobs > 0:
                self._stop_event.wait(self.delay_between_jobs)


job_manager = CollectionJobManager()
