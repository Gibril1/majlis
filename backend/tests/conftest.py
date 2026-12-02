import os
import tempfile
from pathlib import Path

test_dir = Path(tempfile.mkdtemp(prefix="majlis-tests-"))
os.environ["DATABASE_URL"] = f"sqlite:///{test_dir / 'test.db'}"
os.environ["MEDIA_DIR"] = str(test_dir / "media")
os.environ["APP_SECRET"] = "test-secret-with-at-least-thirty-two-characters"
os.environ["BOOTSTRAP_PIN"] = "012345"
os.environ.pop("CLOUDINARY_URL", None)