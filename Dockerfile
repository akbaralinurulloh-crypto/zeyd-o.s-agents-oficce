FROM python:3.13-slim

WORKDIR /app
ENV PYTHONUNBUFFERED=1

# Faqat dashboard kodi ko'chiriladi: office.env va boshqa mahalliy fayllar obrazga tushmaydi.
# Tashqi kutubxona kerak emas.
COPY server.py auth.py muhtasham.py ./
COPY web ./web

USER nobody
CMD ["python", "server.py"]
