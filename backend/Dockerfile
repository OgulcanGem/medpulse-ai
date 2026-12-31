FROM node:22-slim AS web
WORKDIR /src
COPY shared ./shared
COPY frontend ./frontend
RUN cd frontend && npm ci && npm run build

FROM python:3.12-slim
WORKDIR /srv
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*
COPY backend/requirements.txt backend/
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY shared ./shared
COPY backend ./backend
COPY --from=web /src/frontend/dist ./frontend/dist
WORKDIR /srv/backend
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
