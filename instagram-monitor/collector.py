import time
import instaloader
from instaloader.exceptions import (
    ConnectionException,
    LoginRequiredException,
    PrivateProfileNotFollowedException,
    ProfileNotExistsException,
)
from database import (
    get_account,
    get_accounts,
    get_existing_shortcodes_for_account,
    save_reel,
    update_account_collection_result,
)

loader = instaloader.Instaloader(
    download_pictures=False,
    download_videos=False,
    download_video_thumbnails=False,
    save_metadata=False,
    quiet=False,
)


def _classify_exception(username: str, error: Exception):
    if isinstance(error, ProfileNotExistsException):
        return (
            "failed",
            f"Instagram profile @{username} was not found.",
            False,
        )
    if isinstance(error, PrivateProfileNotFollowedException):
        return (
            "private_account",
            f"@{username} is a private Instagram profile. Private accounts cannot be accessed without authorization.",
            False,
        )
    if isinstance(error, LoginRequiredException):
        return (
            "access_restricted",
            f"Instagram blocked unauthenticated access for @{username}. Login or cooldown may be required.",
            False,
        )
    if isinstance(error, ConnectionException):
        msg = str(error).strip()
        lower_msg = msg.lower()
        if "429" in msg or "wait" in lower_msg or "rate" in lower_msg:
            return (
                "access_restricted",
                f"Instagram rate limit reached while checking @{username}: {msg}",
                False,
            )
        if "401" in msg or "403" in msg or "checkpoint" in lower_msg or "login" in lower_msg:
            return (
                "access_restricted",
                f"Instagram access restricted for @{username}: {msg}",
                False,
            )
        return (
            "failed",
            f"Connection issue while fetching @{username}: {msg}",
            True,
        )
    return ("failed", f"Could not collect @{username}: {error}", True)


def collect_account(
    username: str,
    max_videos: int = 15,
    known_stop_threshold: int = 5,
    update_account: bool = True,
):
    clean_username = username.strip().lstrip("@").lower()
    if not get_account(clean_username):
        msg = f"Account @{clean_username} no longer exists; skipping collection."
        print(msg)
        return {
            "status": "failed",
            "username": clean_username,
            "collected": 0,
            "new_reels": 0,
            "updated_reels": 0,
            "error": msg,
            "retryable": False,
        }

    print(f"\nChecking Instagram account: @{clean_username}")

    try:
        profile = instaloader.Profile.from_username(
            loader.context,
            clean_username,
        )

        if profile.is_private and not profile.followed_by_viewer:
            msg = (
                f"@{clean_username} is a private Instagram profile. "
                "Reels cannot be collected without authorization."
            )
            print(msg)
            if update_account:
                update_account_collection_result(
                    clean_username,
                    "private_account",
                    error=msg,
                    reels_collected=0,
                    new_reels_count=0,
                )
            return {
                "status": "private_account",
                "username": clean_username,
                "collected": 0,
                "new_reels": 0,
                "updated_reels": 0,
                "error": msg,
                "retryable": False,
            }

        existing_shortcodes = get_existing_shortcodes_for_account(clean_username)
        has_history = len(existing_shortcodes) > 0

        collected = 0
        new_reels = 0
        updated_reels = 0
        consecutive_existing = 0

        for post in profile.get_posts():
            if not get_account(clean_username):
                print(
                    f"Account @{clean_username} was deleted during collection; aborting remaining posts."
                )
                break

            if not post.is_video:
                continue

            shortcode = post.shortcode
            is_new = shortcode not in existing_shortcodes

            reel = {
                "shortcode": shortcode,
                "username": clean_username,
                "reel_url": f"https://www.instagram.com/reel/{shortcode}/",
                "caption": post.caption or "",
                "published_at": post.date_utc.isoformat(),
                "views": post.video_view_count,
                "likes": post.likes,
                "comments": post.comments,
                "video_url": post.video_url,
                "thumbnail_url": post.url,
            }

            save_reel(reel)
            collected += 1

            if is_new:
                new_reels += 1
                existing_shortcodes.add(shortcode)
                consecutive_existing = 0
                print(f"Saved new Reel: {shortcode}")
            else:
                updated_reels += 1
                consecutive_existing += 1
                print(f"Updated metrics for existing Reel: {shortcode}")

            if max_videos and collected >= max_videos:
                break

            # Incremental sync: stop scanning older history once recent known Reels are refreshed
            if (
                has_history
                and known_stop_threshold > 0
                and consecutive_existing >= known_stop_threshold
            ):
                print(
                    f"Reached {consecutive_existing} consecutive known Reels for @{clean_username}; stopping incremental scan."
                )
                break

        final_status = "completed" if new_reels > 0 else "no_new_reels"
        print(
            f"Finished @{clean_username} [{final_status}]. "
            f"Processed: {collected}, New: {new_reels}, Updated: {updated_reels}"
        )

        if update_account:
            update_account_collection_result(
                clean_username,
                final_status,
                error=None,
                reels_collected=collected,
                new_reels_count=new_reels,
            )

        return {
            "status": final_status,
            "username": clean_username,
            "collected": collected,
            "new_reels": new_reels,
            "updated_reels": updated_reels,
            "error": None,
            "retryable": False,
        }

    except Exception as error:
        status, friendly_error, retryable = _classify_exception(clean_username, error)
        print(friendly_error)
        if update_account:
            update_account_collection_result(
                clean_username,
                status,
                error=friendly_error,
                reels_collected=0,
                new_reels_count=0,
            )
        return {
            "status": status,
            "username": clean_username,
            "collected": 0,
            "new_reels": 0,
            "updated_reels": 0,
            "error": friendly_error,
            "retryable": retryable,
        }


def collect_all_accounts(max_videos: int = 15, delay_seconds: float = 1.5):
    accounts = get_accounts()
    total_saved = 0
    total_new = 0
    errors = []
    processed = 0

    active_accounts = [a for a in accounts if a.get("active", 1)]
    for idx, account in enumerate(active_accounts):
        processed += 1
        result = collect_account(account["username"], max_videos=max_videos)
        total_saved += result.get("collected", 0)
        total_new += result.get("new_reels", 0)
        if result.get("error"):
            errors.append(
                {
                    "username": account["username"],
                    "status": result.get("status"),
                    "error": result["error"],
                }
            )
        if delay_seconds > 0 and idx < len(active_accounts) - 1:
            time.sleep(delay_seconds)

    return {
        "accounts_processed": processed,
        "reels_saved": total_saved,
        "new_reels": total_new,
        "errors": errors,
    }


if __name__ == "__main__":
    collect_all_accounts()
