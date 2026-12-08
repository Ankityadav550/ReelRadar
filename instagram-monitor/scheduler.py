import time
from datetime import datetime, timedelta
from apscheduler.schedulers.blocking import BlockingScheduler
from collector import collect_account
from database import (
    create_collection_job,
    finish_collection_job,
    finish_collection_run,
    get_accounts,
    get_active_collection_job_for_account,
    init_db,
    mark_collection_job_started,
    set_monitoring_meta,
    start_collection_run,
)
from job_manager import SchedulerSingletonLock

init_db()
scheduler = BlockingScheduler()
_scheduler_lock = SchedulerSingletonLock()


def _update_next_run_meta():
    job = scheduler.get_job("instagram_monitor")
    if job and job.next_run_time:
        set_monitoring_meta(
            "next_scheduled_collection_at",
            job.next_run_time.isoformat(),
        )
    else:
        next_approx = (datetime.now().astimezone() + timedelta(minutes=30)).isoformat()
        set_monitoring_meta("next_scheduled_collection_at", next_approx)


def monitor_instagram():
    print("\n===================================")
    print("Instagram monitoring started")
    print("Time:", datetime.now())
    print("===================================")

    run_id = start_collection_run("scheduler")
    total_saved = 0
    errors = []

    try:
        active_accounts = [a for a in get_accounts() if a.get("active", 1)]
        for idx, account in enumerate(active_accounts):
            username = account["username"]
            if get_active_collection_job_for_account(username) is not None:
                print(f"Skipping @{username}: job already queued or collecting.")
                continue

            job = create_collection_job(username, trigger_type="scheduler")
            mark_collection_job_started(job["id"], attempts=1)
            result = collect_account(username, max_videos=15)
            finish_collection_job(
                job["id"],
                status=result.get("status", "failed"),
                reels_collected=result.get("collected", 0),
                new_reels_count=result.get("new_reels", 0),
                error_message=result.get("error"),
                attempts=1,
            )
            total_saved += result.get("collected", 0)
            if result.get("error"):
                errors.append(f"@{username}: {result['error']}")

            if idx < len(active_accounts) - 1:
                time.sleep(1.5)

        status = "partial_error" if errors else "success"
        err_msg = "; ".join(errors) if errors else None
        finish_collection_run(
            run_id,
            status=status,
            reels_saved=total_saved,
            error_message=err_msg,
        )
    except Exception as error:
        print("Monitoring error:", error)
        finish_collection_run(
            run_id, status="error", reels_saved=total_saved, error_message=str(error)
        )

    _update_next_run_meta()
    print("Monitoring cycle completed.")


if __name__ == "__main__":
    if not _scheduler_lock.acquire():
        print(
            "Another ReelRadar scheduler instance is already running. Exiting to avoid duplicate jobs."
        )
        raise SystemExit(0)

    scheduler.add_job(
        monitor_instagram,
        trigger="interval",
        minutes=30,
        id="instagram_monitor",
        max_instances=1,
        coalesce=True,
    )

    monitor_instagram()
    print("Automatic monitoring is running every 30 minutes.")

    try:
        scheduler.start()
    except (KeyboardInterrupt, SystemExit):
        set_monitoring_meta("next_scheduled_collection_at", None)
        _scheduler_lock.release()
        print("Monitoring stopped.")
