"""Backend tests for EventOps API - auth, events, tables, guests, check-in, stats, ownership."""
import os
import uuid
import requests
import pytest

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://seat-manager-12.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"


def _client():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="module")
def admin():
    s = _client()
    r = s.post(f"{API}/auth/login", json={"email": "admin@example.com", "password": "admin123"})
    assert r.status_code == 200, r.text
    return s


@pytest.fixture(scope="module")
def user_b():
    s = _client()
    email = f"TEST_userb_{uuid.uuid4().hex[:8]}@example.com"
    r = s.post(f"{API}/auth/register", json={"name": "User B", "email": email, "password": "pass1234"})
    assert r.status_code == 200, r.text
    return s


# ---- Auth ----
def test_login_admin_sets_cookie(admin):
    assert "access_token" in admin.cookies.get_dict()


def test_me_authenticated(admin):
    r = admin.get(f"{API}/auth/me")
    assert r.status_code == 200
    assert r.json()["email"] == "admin@example.com"


def test_me_unauthenticated():
    r = requests.get(f"{API}/auth/me")
    assert r.status_code == 401


def test_login_invalid():
    r = requests.post(f"{API}/auth/login", json={"email": "admin@example.com", "password": "wrong"})
    assert r.status_code == 401


def test_register_duplicate(user_b):
    me = user_b.get(f"{API}/auth/me").json()
    r = user_b.post(f"{API}/auth/register", json={"name": "x", "email": me["email"], "password": "pass1234"})
    assert r.status_code == 400


# ---- Events CRUD ----
@pytest.fixture(scope="module")
def event_id(admin):
    r = admin.post(f"{API}/events", json={"name": "TEST_Event", "location": "Hall A"})
    assert r.status_code == 200, r.text
    return r.json()["id"]


def test_list_events(admin, event_id):
    r = admin.get(f"{API}/events")
    assert r.status_code == 200
    assert any(e["id"] == event_id for e in r.json())


def test_get_event(admin, event_id):
    r = admin.get(f"{API}/events/{event_id}")
    assert r.status_code == 200
    assert r.json()["name"] == "TEST_Event"


def test_update_event(admin, event_id):
    r = admin.put(f"{API}/events/{event_id}", json={"name": "TEST_Event_Upd", "location": "Hall B"})
    assert r.status_code == 200
    assert r.json()["name"] == "TEST_Event_Upd"
    g = admin.get(f"{API}/events/{event_id}").json()
    assert g["name"] == "TEST_Event_Upd"


# ---- Tables ----
def test_tables_crud(admin, event_id):
    r = admin.post(f"{API}/events/{event_id}/tables", json={"name": "T1", "capacity": 4})
    assert r.status_code == 200
    tid = r.json()["id"]
    r2 = admin.get(f"{API}/events/{event_id}/tables")
    assert r2.status_code == 200 and any(t["id"] == tid for t in r2.json())
    # delete
    r3 = admin.delete(f"{API}/events/{event_id}/tables/{tid}")
    assert r3.status_code == 200


# ---- Guests + check-in + stats ----
def test_guest_flow_and_checkin(admin, event_id):
    # create table for assignment
    t = admin.post(f"{API}/events/{event_id}/tables", json={"name": "T2", "capacity": 8}).json()
    # create guest
    g = admin.post(f"{API}/events/{event_id}/guests", json={"name": "TEST_Guest", "contact": "a@b.com"}).json()
    assert g["status"] == "invited"
    assert g["qr_token"]
    gid = g["id"]
    # update status -> confirmed
    r = admin.put(f"{API}/events/{event_id}/guests/{gid}", json={"status": "confirmed", "table_id": t["id"], "seat_label": "S1"})
    assert r.status_code == 200 and r.json()["status"] == "confirmed"
    # check-in via qr
    r2 = admin.post(f"{API}/events/{event_id}/check-in", json={"qr_token": g["qr_token"]})
    assert r2.status_code == 200, r2.text
    assert r2.json()["status"] == "checked_in"
    assert r2.json()["checked_in_at"]
    # stats
    s = admin.get(f"{API}/events/{event_id}/stats").json()
    assert s["total"] >= 1 and s["checked_in"] >= 1 and s["tables"] >= 1
    # delete table unassigns
    admin.delete(f"{API}/events/{event_id}/tables/{t['id']}")
    g2 = [x for x in admin.get(f"{API}/events/{event_id}/guests").json() if x["id"] == gid][0]
    assert g2["table_id"] is None
    # invalid status
    bad = admin.put(f"{API}/events/{event_id}/guests/{gid}", json={"status": "weird"})
    assert bad.status_code == 400
    # delete guest
    d = admin.delete(f"{API}/events/{event_id}/guests/{gid}")
    assert d.status_code == 200


# ---- Ownership ----
def test_ownership_isolation(admin, user_b, event_id):
    r = user_b.get(f"{API}/events/{event_id}")
    assert r.status_code == 404
    r2 = user_b.get(f"{API}/events/{event_id}/guests")
    assert r2.status_code == 404
    r3 = user_b.post(f"{API}/events/{event_id}/tables", json={"name": "X"})
    assert r3.status_code == 404


# ---- Cascade delete ----
def test_event_cascade_delete(admin):
    e = admin.post(f"{API}/events", json={"name": "TEST_Cascade"}).json()
    eid = e["id"]
    admin.post(f"{API}/events/{eid}/tables", json={"name": "T"})
    admin.post(f"{API}/events/{eid}/guests", json={"name": "G"})
    d = admin.delete(f"{API}/events/{eid}")
    assert d.status_code == 200
    assert admin.get(f"{API}/events/{eid}").status_code == 404


# ---- Logout ----
def test_logout_clears_cookies():
    s = _client()
    s.post(f"{API}/auth/login", json={"email": "admin@example.com", "password": "admin123"})
    r = s.post(f"{API}/auth/logout")
    assert r.status_code == 200
    r2 = s.get(f"{API}/auth/me")
    assert r2.status_code == 401
