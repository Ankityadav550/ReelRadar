
from database import get_reels

reels = get_reels()

if not reels:
    print("No Reels found in database.")
else:
    # Find the most recently published Reel
    latest = max(
        reels,
        key=lambda reel: reel.get("published_at") or ""
    )

    print("\nLATEST PUBLISHED REEL")
    print("=====================")

    for key, value in latest.items():
        print(f"{key}: {value}")
