import subprocess, sys, json

CLI = "translate_cli.py"
payload = json.dumps({"text": "اختبار", "source": "ar", "target": "en"})
cwd = __file__ and __import__("os").path.dirname(__file__)
proc = subprocess.Popen(
    [sys.executable, "-u", CLI],
    stdin=subprocess.PIPE,
    stdout=subprocess.PIPE,
    stderr=subprocess.PIPE,
    cwd=cwd,
)
out, err = proc.communicate(payload.encode("utf-8"))
print("OUT repr:", out)
print("OUT as utf8:", None if out is None else out.decode("utf-8", errors="replace"))
print("OUT bytes:", list(out))
print("ERR:", err.decode("utf-8", errors="replace"))
