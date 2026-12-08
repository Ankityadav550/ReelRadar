
from database import get_connection

conn = get_connection()

cursor = conn.execute(
    "DELETE FROM accounts WHERE username = ?",
    ("test_instagram_account",)
)

conn.commit()
conn.close()

print("Test account removed successfully!")
