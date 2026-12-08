import os
import tempfile
import unittest
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

import database
from google_sheets import _format_published_at_ist


IST = ZoneInfo("Asia/Kolkata")
FIXED_NOW = datetime(2026, 12, 9, 12, 0, tzinfo=IST)


class TimezoneFilteringTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.original_db_name = database.DB_NAME
        database.DB_NAME = os.path.join(self.temp_dir.name, "test.db")
        database.init_db()

    def tearDown(self):
        database.DB_NAME = self.original_db_name
        self.temp_dir.cleanup()

    def add_reel(self, shortcode, published_at):
        database.save_reel(
            {
                "shortcode": shortcode,
                "username": "timezone_test",
                "published_at": published_at,
            }
        )

    def test_today_uses_ist_midnight_and_excludes_reel_from_yesterday(self):
        self.add_reel("before-midnight", "2026-12-08T18:29:00")
        self.add_reel("at-midnight", "2026-12-08T18:30:00+00:00")
        self.add_reel("after-midnight", "2026-12-08T18:35:00Z")

        start_date, end_date = database.resolve_date_range("today", now=FIXED_NOW)
        results = database.search_reels(
            date_preset="custom",
            start_date=start_date,
            end_date=end_date,
        )

        self.assertEqual((start_date, end_date), ("2026-12-09", "2026-12-09"))
        self.assertEqual(
            {reel["shortcode"] for reel in results["items"]},
            {"at-midnight", "after-midnight"},
        )

    def test_utc_midnight_transition_uses_the_ist_calendar_day(self):
        just_before_ist_midnight = datetime(2026, 12, 8, 18, 29, tzinfo=timezone.utc)
        at_ist_midnight = datetime(2026, 12, 8, 18, 30, tzinfo=timezone.utc)

        self.assertEqual(
            database.resolve_date_range("today", now=just_before_ist_midnight),
            ("2026-12-08", "2026-12-08"),
        )
        self.assertEqual(
            database.resolve_date_range("today", now=at_ist_midnight),
            ("2026-12-09", "2026-12-09"),
        )

    def test_date_presets_and_custom_range_use_inclusive_ist_dates(self):
        self.assertEqual(
            database.resolve_date_range("yesterday", now=FIXED_NOW),
            ("2026-12-08", "2026-12-08"),
        )
        self.assertEqual(
            database.resolve_date_range("last_7_days", now=FIXED_NOW),
            ("2026-12-03", "2026-12-09"),
        )
        self.assertEqual(
            database.resolve_date_range("last_30_days", now=FIXED_NOW),
            ("2026-11-10", "2026-12-09"),
        )
        self.assertEqual(
            database.resolve_date_range("last_90_days", now=FIXED_NOW),
            ("2026-09-11", "2026-12-09"),
        )
        self.assertEqual(
            database.resolve_date_range("this_month", now=FIXED_NOW),
            ("2026-12-01", "2026-12-09"),
        )
        self.assertEqual(
            database.resolve_date_range("previous_month", now=FIXED_NOW),
            ("2026-11-01", "2026-11-30"),
        )
        self.assertEqual(
            database.resolve_date_range(
                "custom",
                "2026-12-01",
                "2026-12-05",
                now=FIXED_NOW,
            ),
            ("2026-12-01", "2026-12-05"),
        )

    def test_sqlite_timestamp_is_preserved_and_sheets_add_ist_display(self):
        original_timestamp = "2026-12-08T18:29:00"
        self.add_reel("original-timestamp", original_timestamp)

        reel = database.get_reel_by_shortcode("original-timestamp")

        self.assertEqual(reel["published_at"], original_timestamp)
        self.assertEqual(
            _format_published_at_ist(original_timestamp),
            "2026-12-08 11:59 PM IST",
        )


if __name__ == "__main__":
    unittest.main()
