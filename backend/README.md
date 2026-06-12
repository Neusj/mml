# MML Backend

## Run

```bash
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver 0.0.0.0:82
```

API:
- `GET http://127.0.0.1:82/api/exercise/`
