from datetime import date
import psycopg
from psycopg.rows import dict_row
from app.core.config import settings
from app.core.database import _build_conninfo
from app.core.security import hash_secret

GYM_NAME = "VAISHNAVI KANNA GYM"

EXTRA_PAID_NAMES = [
    "Sandeep Reddy", "Chaitanya Rao", "Nikhil Rao", "Ajay Kumar", "Rohan Sharma",
    "Vishal Varma", "Karthik Goud", "Manoj Naidu", "Srinivas Yadav", "Rajesh Babu",
    "Pavan Reddy", "Teja Chowdary", "Lokesh Sharma", "Harish Goud", "Surya Naidu",
    "Vinay Kumar", "Rakesh Varma", "Dinesh Rao", "Gopal Yadav", "Ashok Reddy",
    "Sunil Babu", "Prasad Naidu", "Kishore Goud", "Santosh Sharma", "Mohan Rao",
    "Shiva Kumar", "Ganesh Reddy", "Bhargav Chowdary", "Varun Varma", "Akash Yadav",
    "Sneha Reddy", "Kavya Sharma", "Swathi Naidu", "Priya Rao", "Anjali Goud",
    "Meghana Varma", "Ravali Kumar", "Deepthi Chowdary", "Keerthi Yadav", "Niharika Babu",
    "Rithvik Reddy", "Sai Krishna", "Phani Kumar", "Sudheer Rao", "Yashwanth Goud",
    "Abhilash Varma", "Madhav Naidu", "Pranay Sharma", "Nagesh Yadav", "Charan Reddy",
    "Rohith Babu", "Aditya Chowdary", "Shankar Rao",
]

PAID_TILL_DATES = [
    "2027-01-02", "2027-01-04", "2027-01-07", "2027-01-10", "2027-01-13",
    "2027-01-14", "2027-01-17", "2027-01-19", "2027-01-20", "2027-01-22",
    "2027-01-26", "2027-01-28", "2026-12-30", "2026-12-31",
]


def seed() -> None:
    print(f'[Seed] Connecting to "{settings.DB_NAME}"...')
    with psycopg.connect(_build_conninfo(), row_factory=dict_row) as conn:
        with conn.transaction():
            existing = conn.execute("SELECT id FROM gyms WHERE name = %s LIMIT 1", (GYM_NAME,)).fetchone()
            if existing:
                print("[Seed] Gym already seeded — skipping duplicate seed.")
                return

            gym_id = conn.execute(
                "INSERT INTO gyms (name, phone, address) VALUES (%s, '9848000001', 'Hyderabad, Telangana') RETURNING id",
                (GYM_NAME,),
            ).fetchone()["id"]

            admin_hash = hash_secret("admin123")
            pin_hash = hash_secret("1234")

            admin_id = conn.execute(
                """
                INSERT INTO users (gym_id, full_name, phone, email, password_hash, role, staff_role_label, can_use_app)
                VALUES (%s, 'Gym Owner', '9848000001', 'owner@kannagym.com', %s, 'admin', 'Owner', TRUE)
                RETURNING id
                """,
                (gym_id, admin_hash),
            ).fetchone()["id"]

            ramesh_id = conn.execute(
                """
                INSERT INTO users (gym_id, full_name, phone, password_hash, role, staff_role_label, can_use_app)
                VALUES (%s, 'Ramesh Goud', '9848012345', %s, 'staff', 'Trainer', TRUE)
                RETURNING id
                """,
                (gym_id, pin_hash),
            ).fetchone()["id"]

            padma_id = conn.execute(
                """
                INSERT INTO users (gym_id, full_name, phone, password_hash, role, staff_role_label, can_use_app)
                VALUES (%s, 'Padma Rao', '9848067890', %s, 'staff', 'Front desk', TRUE)
                RETURNING id
                """,
                (gym_id, pin_hash),
            ).fetchone()["id"]

            conn.execute(
                """
                INSERT INTO users (gym_id, full_name, phone, password_hash, role, staff_role_label, can_use_app)
                VALUES
                  (%s, 'Srinu Yadav', '9848024680', %s, 'staff', 'Cleaner', TRUE),
                  (%s, 'Bhaskar Naidu', '9848013579', %s, 'staff', 'Trainer', FALSE)
                """,
                (gym_id, pin_hash, gym_id, pin_hash),
            )

            plan_map = {}
            for name, days, price, order in [
                ("1 Month", 30, 1200, 1),
                ("3 Months", 90, 3000, 2),
                ("6 Months", 180, 5500, 3),
                ("1 Year", 365, 10000, 4),
            ]:
                plan_map[name] = conn.execute(
                    """
                    INSERT INTO membership_plans (gym_id, name, duration_days, price_inr, sort_order)
                    VALUES (%s, %s, %s, %s, %s) RETURNING id
                    """,
                    (gym_id, name, days, price, order),
                ).fetchone()["id"]

            cat_map = {r["slug"]: r["id"] for r in conn.execute("SELECT id, slug FROM expense_categories").fetchall()}

            member_ids = {}

            def add_member(key, name, phone, status, plan, fee, joined, paid_till):
                mid = conn.execute(
                    """
                    INSERT INTO members (gym_id, plan_id, full_name, phone, status, agreed_fee, joined_on, paid_till, created_by)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING id
                    """,
                    (gym_id, plan_map[plan], name, phone, status, fee, date.fromisoformat(joined), date.fromisoformat(paid_till), admin_id),
                ).fetchone()["id"]
                member_ids[key] = mid
                return mid

            # 15 Featured Paid
            for args in [
                ("arjun", "Arjun Reddy", "9848112233", "paid", "1 Month", 1200, "2026-12-25", "2027-01-24"),
                ("karthik", "Karthik Chowdary", "9848223344", "paid", "3 Months", 3000, "2026-12-24", "2027-03-25"),
                ("sai", "Sai Goud", "9848334455", "paid", "1 Month", 1200, "2026-12-22", "2027-01-24"),
                ("ravi", "Ravi Naidu", "9848445566", "paid", "1 Month", 1200, "2026-09-05", "2027-01-05"),
                ("naveen", "Naveen Sharma", "9848556677", "paid", "3 Months", 3000, "2026-08-16", "2027-02-16"),
                ("suresh", "Suresh Rao", "9848667788", "paid", "1 Month", 1200, "2026-07-15", "2027-01-15"),
                ("mahesh", "Mahesh Babu", "9848778899", "paid", "1 Month", 1200, "2026-06-30", "2026-12-30"),
                ("vamsi", "Vamsi Yadav", "9848889900", "paid", "1 Month", 1200, "2026-08-12", "2027-01-12"),
                ("harsha", "Harsha Kumar", "9848990011", "paid", "1 Month", 1200, "2026-09-23", "2027-01-23"),
                ("kiran", "Kiran Reddy", "9849001122", "paid", "1 Month", 1200, "2026-08-09", "2027-01-09"),
                ("lakshmi", "Lakshmi Goud", "9849112233", "paid", "1 Month", 1200, "2026-07-06", "2027-01-06"),
                ("sravani", "Sravani Sharma", "9801570935", "paid", "1 Month", 1200, "2026-08-19", "2027-01-03"),
                ("pooja", "Pooja Varma", "9849334455", "paid", "1 Month", 1200, "2026-08-16", "2027-01-16"),
                ("rahul", "Rahul Rao", "9849445566", "paid", "1 Month", 1200, "2026-07-31", "2026-12-31"),
                ("venkat", "Venkat Babu", "9849556677", "paid", "1 Month", 1200, "2026-09-11", "2027-01-11"),
            ]:
                add_member(*args)

            # 12 Unpaid
            for args in [
                ("praveen_v", "Praveen Varma", "9801456123", "unpaid", "3 Months", 3000, "2026-07-29", "2026-10-29"),
                ("praveen_k", "Praveen Kumar", "9801554433", "unpaid", "3 Months", 3000, "2026-08-01", "2026-11-01"),
                ("deepak", "Deepak Reddy", "9801665544", "unpaid", "1 Month", 1200, "2026-10-08", "2026-11-08"),
                ("anil_y", "Anil Yadav", "9801776655", "unpaid", "1 Month", 1200, "2026-10-22", "2026-11-22"),
                ("praveen_g", "Praveen Goud", "9801887766", "unpaid", "3 Months", 3000, "2026-08-29", "2026-11-29"),
                ("anil_c", "Anil Chowdary", "9801256748", "unpaid", "1 Month", 1200, "2026-08-20", "2026-12-20"),
                ("vijay", "Vijay Kumar", "9802200001", "unpaid", "1 Month", 1200, "2026-11-04", "2026-12-04"),
                ("naresh", "Naresh Goud", "9802200002", "unpaid", "1 Month", 1200, "2026-11-07", "2026-12-07"),
                ("ramesh_v", "Ramesh Varma", "9802200003", "unpaid", "3 Months", 3000, "2026-09-11", "2026-12-11"),
                ("sagar", "Sagar Reddy", "9802200004", "unpaid", "1 Month", 1200, "2026-11-14", "2026-12-14"),
                ("babu_r", "Babu Rao", "9802200005", "unpaid", "1 Month", 1200, "2026-11-17", "2026-12-17"),
                ("kalyan", "Kalyan Yadav", "9802200006", "unpaid", "1 Month", 1200, "2026-11-22", "2026-12-22"),
            ]:
                add_member(*args)

            # 6 Stopped
            add_member("divya", "Divya Naidu", "9849223344", "stopped", "1 Month", 1200, "2026-05-14", "2026-09-14")
            for i, name in enumerate(["Suresh Goud", "Murali Rao", "Pallavi Sharma", "Ranjith Reddy", "Aishwarya Naidu"]):
                add_member(f"st_{i}", name, f"980330000{i + 1}", "stopped", "1 Month", 1200, f"2026-04-{i + 5:02d}", f"2026-08-{i + 5:02d}")

            # 53 Extra Paid (Total 86 = 68 Paid + 12 Unpaid + 6 Stopped)
            extra_ids = []
            for i, name in enumerate(EXTRA_PAID_NAMES):
                is3m = i % 5 == 0
                extra_ids.append(
                    add_member(
                        f"p_{i}",
                        name,
                        f"9847{100000 + i * 137}"[:10],
                        "paid",
                        "3 Months" if is3m else "1 Month",
                        3000 if is3m else 1200,
                        f"2026-08-{(i % 27) + 1:02d}",
                        PAID_TILL_DATES[i % len(PAID_TILL_DATES)],
                    )
                )

            def add_pay(mid, amount, paid_on, plan="1 Month"):
                conn.execute(
                    """
                    INSERT INTO payments (gym_id, member_id, plan_id, amount, payment_method, paid_on, recorded_by)
                    VALUES (%s, %s, %s, %s, 'cash', %s, %s)
                    """,
                    (gym_id, mid, plan_map[plan], amount, date.fromisoformat(paid_on), admin_id),
                )

            # Dec 25 (Today: ₹5,400)
            add_pay(member_ids["sai"], 1200, "2026-12-25")
            add_pay(member_ids["karthik"], 3000, "2026-12-25", "3 Months")
            add_pay(member_ids["arjun"], 1200, "2026-12-25")

            # Dec 19–24
            add_pay(member_ids["harsha"], 1200, "2026-12-24")
            add_pay(member_ids["vamsi"], 1200, "2026-12-24")
            add_pay(member_ids["ravi"], 1200, "2026-12-22")
            add_pay(member_ids["pooja"], 1200, "2026-12-21")
            add_pay(member_ids["suresh"], 1200, "2026-12-21")
            add_pay(member_ids["venkat"], 1200, "2026-12-20")
            add_pay(member_ids["lakshmi"], 1200, "2026-12-19")

            # Dec 1–18 (Total Dec = ₹62,400 exact)
            for dt, amt, mid in [
                ("2026-12-18", 2400, extra_ids[0]), ("2026-12-17", 6600, extra_ids[1]),
                ("2026-12-16", 3600, extra_ids[2]), ("2026-12-15", 1200, member_ids["suresh"]),
                ("2026-12-14", 2400, extra_ids[3]), ("2026-12-13", 3000, extra_ids[4]),
                ("2026-12-12", 2400, extra_ids[5]), ("2026-12-11", 3600, extra_ids[6]),
                ("2026-12-10", 1200, member_ids["kiran"]), ("2026-12-09", 6000, extra_ids[7]),
                ("2026-12-08", 2400, extra_ids[8]), ("2026-12-07", 3000, extra_ids[9]),
                ("2026-12-06", 1200, member_ids["lakshmi"]), ("2026-12-05", 1200, member_ids["ravi"]),
                ("2026-12-04", 1200, member_ids["sravani"]), ("2026-12-03", 3600, extra_ids[10]),
                ("2026-12-02", 1200, extra_ids[11]), ("2026-12-01", 2400, extra_ids[12]),
            ]:
                add_pay(mid, amt, dt)

            # Sravani history
            add_pay(member_ids["sravani"], 1200, "2026-11-04")
            add_pay(member_ids["sravani"], 1200, "2026-10-05")

            # Expenses (Total Dec = ₹64,500 exact, Today = ₹800)
            for slug, title, amount, spent_on in [
                ("cleaning", "Cleaning", 500, "2026-12-25"),
                ("water", "Water cans", 300, "2026-12-25"),
                ("equipment", "Maintenance", 1100, "2026-12-24"),
                ("water", "Water cans", 250, "2026-12-23"),
                ("cleaning", "Cleaning", 450, "2026-12-22"),
                ("cleaning", "Cleaning", 600, "2026-12-21"),
                ("water", "Water cans", 300, "2026-12-20"),
                ("cleaning", "Cleaning", 400, "2026-12-19"),
                ("water", "Water cans", 600, "2026-12-18"),
                ("cleaning", "Cleaning supplies", 1200, "2026-12-16"),
                ("equipment", "Treadmill service", 2500, "2026-12-15"),
                ("other", "Wi-Fi & music", 1100, "2026-12-12"),
                ("salary", "Staff advance", 9000, "2026-12-10"),
                ("electricity", "Electricity bill", 8200, "2026-12-05"),
                ("rent", "Gym rent", 38000, "2026-12-01"),
            ]:
                conn.execute(
                    """
                    INSERT INTO expenses (gym_id, category_id, title, amount, spent_on, payment_method, recorded_by)
                    VALUES (%s, %s, %s, %s, %s, 'cash', %s)
                    """,
                    (gym_id, cat_map[slug], title, amount, date.fromisoformat(spent_on), admin_id),
                )

            # Member requests
            conn.execute(
                """
                INSERT INTO member_requests (gym_id, full_name, phone, plan_id, estimated_fee, requested_by, status, requested_on)
                VALUES
                  (%s, 'Nikhil Varma', '9848771122', %s, 1200, %s, 'waiting', '2026-12-25'),
                  (%s, 'Anusha Reddy', '9848882233', %s, 3000, %s, 'waiting', '2026-12-25'),
                  (%s, 'Tarun Kumar',  '9848993344', %s, 1200, %s, 'added',   '2026-12-22'),
                  (%s, 'Bharath Goud', '9848114455', %s, 1200, %s, 'rejected','2026-12-19')
                """,
                (
                    gym_id, plan_map["1 Month"], ramesh_id,
                    gym_id, plan_map["3 Months"], padma_id,
                    gym_id, plan_map["1 Month"], ramesh_id,
                    gym_id, plan_map["1 Month"], ramesh_id,
                ),
            )

    print("[Seed] Done!")
    print("  Owner login -> 9848000001 / admin123")
    print("  Staff login -> 9848012345 (Ramesh) / PIN 1234")


if __name__ == "__main__":
    seed()
