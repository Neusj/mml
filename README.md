# MML – MVP Entrenamiento Auditivo

Proyecto mínimo y separando backend y frontend desde el día 1.

## Estructura

```text
mml/
├── backend/
└── frontend/
```

## Qué hace este MVP

- Backend Django + DRF
- Endpoint sin auth: `GET /api/exercise/`
- Frontend React + Vite
- Día 1: ejercicio grave / agudo
- Reproduce tono generado en el navegador
- Usuario responde
- Feedback inmediato
- Botón para siguiente ejercicio

## Levantar backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver 0.0.0.0:82
```

Backend disponible en:
- `http://127.0.0.1:82/api/exercise/`

## Levantar frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend disponible en:
- `http://127.0.0.1:5173`

## Flujo MVP

1. Reproducir sonido
2. Elegir grave o agudo
3. Ver feedback
4. Ir al siguiente ejercicio
