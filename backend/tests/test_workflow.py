from fastapi.testclient import TestClient

from app.api import LOGIN_ATTEMPTS, app


def test_admin_and_library_workflow():
    LOGIN_ATTEMPTS.clear()
    with TestClient(app) as primary, TestClient(app) as scoped:
        assert primary.post("/api/login", json={"pin": "012345"}).status_code == 200
        scholar = primary.post("/api/admin/scholars", json={"name": "Scholar One"}).json()
        other = primary.post("/api/admin/scholars", json={"name": "Scholar Two"}).json()
        collection = primary.post("/api/admin/collections", json={"scholar_id": scholar["id"], "title": "Lessons"}).json()
        account = primary.post("/api/admin/admins", json={"name": "Editor", "scholar_ids": [scholar["id"]]}).json()
        assert scoped.post("/api/login", json={"pin": account["pin"]}).status_code == 200
        assert scoped.post("/api/admin/collections", json={"scholar_id": other["id"], "title": "Denied"}).status_code == 403
        assert scoped.get("/api/admin/admins").status_code == 403
        upload = scoped.post("/api/admin/recordings", data={"collection_id": collection["id"], "title": "First lesson"}, files={"file": ("lesson.mp3", b"ID3test", "audio/mpeg")})
        assert upload.status_code == 200
        recording = upload.json()
        assert primary.get("/api/library").json()["recordings"] == []
        assert primary.get(f"/api/recordings/{recording['id']}/download").status_code == 404
        recording["published"] = True
        assert scoped.put(f"/api/admin/recordings/{recording['id']}", json=recording).status_code == 200
        assert primary.get("/api/library").json()["recordings"][0]["title"] == "First lesson"
        download = primary.get(f"/api/recordings/{recording['id']}/download")
        assert download.status_code == 200
        assert download.content == b"ID3test"
        assert any(event["actor"] == "Editor" and event["action"] == "recording.created" for event in primary.get("/api/admin/audit").json())
        assert primary.post(f"/api/admin/admins/{account['admin']['id']}/disable").status_code == 200
        assert scoped.get("/api/me").status_code == 401