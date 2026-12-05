FROM python:3.11-slim
WORKDIR /app
COPY tracking/requirements.lock.txt /app/requirements.txt
RUN pip install --no-cache-dir -r requirements.txt
COPY tracking /app/tracking
USER 65534
CMD ["python","-m","uvicorn","tracking.main:app","--host","0.0.0.0","--port","4311"]
