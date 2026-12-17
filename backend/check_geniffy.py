"""Live check: save, recall, erase. Run from backend/:  python check_geniffy.py"""
from app.config import get_settings
from app.services.memory import _client

if not get_settings().has_geniffy_key():
    raise SystemExit("Set GENIFFY_API_KEY in backend/.env first.")

client = _client()
space = client.space("test_smoke")
source = space.memories.add("Test patient has a penicillin allergy.", external_id="record")
space.sources.wait(source.id)
print(space.briefing(cue="fever, doctor wants to prescribe an antibiotic"))
client.forget_space("test_smoke")
print("Test space erased.")
