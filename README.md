# BANK3 локал ажиллуулах заавар

## Backend

PowerShell-ийн эхний цонхонд:

```powershell
cd C:\BANK3\BankProject
python -m pip install -r requirements.txt
python manage.py migrate
python manage.py runserver 127.0.0.1:8000
```

Backend анхдагчаар локал SQLite өгөгдлийн сан ашиглана. Хөгжүүлэлтийн үед (`DJANGO_DEBUG=true`) шинээр бүртгүүлсэн demo данс 1,000,000₮ туршилтын эхний үлдэгдэлтэй үүснэ. `BANK_DEMO_OPENING_BALANCE`-аар дүнг өөрчилж болно. `DJANGO_DEBUG=false` үед ийм үлдэгдэл автоматаар олгохгүй.

Өдрийн шилжүүлгийн лимит анхдагчаар 100,000,000₮. `BANK_DAILY_TRANSFER_LIMIT` орчны хувьсагчаар өөрчилж болно.

## Frontend

PowerShell-ийн хоёр дахь цонхонд:

```powershell
cd C:\BANK3\frontend
npm ci
npm run dev
```

http://localhost:3000 хаягийг нээнэ. Next.js `/api/*` хүсэлтийг `http://127.0.0.1:8000` Django backend руу дамжуулна. Backend-ийн хаяг өөр бол Next.js-ийг эхлүүлэхээс өмнө `$env:DJANGO_API_URL` тохируулна.

## Шалгалт

```powershell
cd C:\BANK3\BankProject
python manage.py test BankApp
```

PostgreSQL ашиглах бол `BANK_DB_ENGINE=postgres` болон `BANK_DB_NAME`, `BANK_DB_USER`, `BANK_DB_PASSWORD`, `BANK_DB_HOST`, `BANK_DB_PORT` тохируулж `psycopg[binary]` суулгана. Нууц үг сэргээх хөгжүүлэлтийн код локал дэлгэц дээр харагдана. Production email илгээхэд `DJANGO_DEBUG=false` болон `DJANGO_SECRET_KEY`, `BANK_EMAIL_HOST`, `BANK_EMAIL_PORT`, `BANK_EMAIL_USER`, `BANK_EMAIL_PASSWORD`, `BANK_FROM_EMAIL` шаардлагатай.

Данс бүртгэх, нэвтрэх, session хамгаалалт, үлдэгдэл ба хуулга, данс хоорондын шилжүүлэг, өдрийн лимит, хадгалсан хүлээн авагч, QR нэхэмжлэл, тусламжийн хүсэлт, профайл болон нууц үгийн урсгалууд ажиллана. Бодит карт гаргалт, үүрэн холбооны цэнэглэлт, валютын амьд ханшид тус тусын үйлчилгээ үзүүлэгчийн API эрх/нууц түлхүүр шаардлагатай; тэр интеграц байхгүй үед demo өгөгдлийг бодит мэт харуулахгүй.
