"""Compatibility entry point. Original playlists are never rewritten."""
from pathlib import Path
import runpy

if __name__ == "__main__":
    runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/playlist.py"), run_name="__main__")
