import base64
import hashlib
import hmac
import json
import re
import secrets
from datetime import timedelta
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from io import BytesIO

from django.contrib.auth.hashers import check_password, make_password
from django.conf import settings
from django.core.mail import send_mail
from django.db import IntegrityError, transaction
from django.db.models import Q, Sum
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt, csrf_protect

from BankApp.models import Account, BankSession, PasswordResetCode, QRCode, SavedRecipient, SupportRequest, Transaction, User
from BankProject.settings import sendResponse


def reply(request, code=200, data=None, action="no action", status=None):
    return JsonResponse(sendResponse(request, code, data or [], action), status=status or (200 if code == 200 else 400))


def payload(request):
    try:
        value = json.loads(request.body or b"{}")
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None
    return value if isinstance(value, dict) else None


def required(data, *fields):
    return all(data.get(field) not in (None, "") for field in fields)


def fail(request, code, message, action="no action", status=None):
    return reply(request, code, [{"error": message}], action, status)


def user_data(user):
    return {"account_id": user.pk, "email": user.email, "firstname": user.firstname,
            "lastname": user.lastname, "status": user.status,
            "created_at": user.created_at.isoformat() if user.created_at else None}


def account_data(account):
    return {"account_id": account.account_id, "account_number": account.account_number,
            "balance": str(account.balance), "currency": account.currency,
            "account_token": account.account_token}


def ensure_bank_account(user):
    opening_balance = Decimal(getattr(settings, "BANK_DEMO_OPENING_BALANCE", "0.00")) if settings.DEBUG else Decimal("0.00")
    try:
        with transaction.atomic():
            account, created = Account.objects.get_or_create(account=user, defaults={"balance": opening_balance})
            if created and opening_balance > 0:
                Transaction.objects.create(account=account, amount=opening_balance, currency=account.currency,
                    transaction_type="opening_balance", status="completed", description="Demo дансны эхний үлдэгдэл",
                    balance=opening_balance)
        return account
    except IntegrityError:
        # If concurrent requests created the same one-to-one account, return that row.
        return Account.objects.get(account=user)


def transaction_data(item):
    return {"transaction_id": item.pk, "account_id": item.account_id,
            "default_account_id": item.account.account_number,
            "secondary_account_id": item.counterparty_account_number or None,
            "amount": str(item.amount), "currency": item.currency,
            "transaction_type": item.transaction_type, "status": item.status,
            "description": item.description, "balance": str(item.balance),
            "created_at": item.created_at.isoformat() if item.created_at else None}


def password_hash(value):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9a-fA-F]{64}", value):
        return None
    return make_password(value.lower())


def check_client_password(user, supplied_hash):
    if check_password(supplied_hash.lower(), user.passwordhash):
        return True
    # Upgrade accounts created by the old API, which stored the client digest directly.
    if secrets.compare_digest(user.passwordhash.lower(), supplied_hash.lower()):
        user.passwordhash = make_password(supplied_hash.lower())
        user.save(update_fields=["passwordhash"])
        return True
    return False


def method_post(request, action_name):
    if request.method != "POST":
        return None, fail(request, 1001, "POST хүсэлт ашиглана уу.", action_name, 405)
    data = payload(request)
    if data is None:
        return None, fail(request, 1002, "JSON хүсэлт буруу байна.", action_name, 400)
    return data, None


def db_error(request, action, error):
    if isinstance(error, IntegrityError):
        return fail(request, 1008, "И-мэйл эсвэл дансны мэдээлэл давхардсан байна.", action, 409)
    return fail(request, 1006, "Өгөгдлийн сантай ажиллах үед алдаа гарлаа.", action, 500)


def authenticated_user(request, account_id, action):
    header = request.headers.get("Authorization", "")
    if not header.startswith("Bearer "):
        return None, fail(request, 1007, "Нэвтэрч орно уу.", action, 401)
    token = header[7:].strip()
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    session = BankSession.objects.select_related("user").filter(
        token_hash=token_hash, revoked_at__isnull=True, expires_at__gt=timezone.now(), user__status="active"
    ).first()
    if not session or not hmac.compare_digest(session.token_hash, token_hash):
        return None, fail(request, 1007, "Нэвтрэх хугацаа дууссан байна. Дахин нэвтэрнэ үү.", action, 401)
    if str(session.user.pk) != str(account_id):
        return None, fail(request, 1007, "Энэ хүсэлтийг хийх эрхгүй байна.", action, 403)
    return session.user, None


@csrf_exempt
def health(request):
    return reply(request, data=[{"status": "ok", "database": "ready"}], action="health")


@csrf_exempt
def dt_register(request):
    data, error = method_post(request, "register")
    if error: return error
    action = data.get("action", "register")
    if not required(data, "email", "firstname", "lastname", "passwordhash"):
        return fail(request, 1003, "И-мэйл, нэр, овог, нууц үгээ бөглөнө үү.", action)
    email = str(data["email"]).strip().lower()
    digest = password_hash(data["passwordhash"])
    if not digest: return fail(request, 1003, "Нууц үгийн формат буруу байна.", action)
    if "@" not in email or len(str(data["firstname"]).strip()) > 100 or len(str(data["lastname"]).strip()) > 100:
        return fail(request, 1003, "Бүртгэлийн мэдээллээ шалгана уу.", action)
    try:
        with transaction.atomic():
            user = User.objects.create(email=email, firstname=str(data["firstname"]).strip(),
                                       lastname=str(data["lastname"]).strip(), passwordhash=digest)
            account = ensure_bank_account(user)
        return reply(request, data=[{**account_data(account), "account_token": account.account_token}], action=action)
    except Exception as exc:
        return db_error(request, action, exc)


@csrf_exempt
def dt_login(request):
    data, error = method_post(request, "login")
    if error: return error
    action = data.get("action", "login")
    if not required(data, "email", "passwordhash"):
        return fail(request, 1003, "И-мэйл болон нууц үгээ оруулна уу.", action)
    user = User.objects.filter(email=str(data["email"]).strip().lower()).first()
    if not user or user.status != "active" or not check_client_password(user, str(data["passwordhash"])):
        return fail(request, 1007, "И-мэйл эсвэл нууц үг буруу байна.", action, 401)
    try:
        ensure_bank_account(user)
    except Exception as exc:
        return db_error(request, action, exc)
    raw_token = secrets.token_urlsafe(40)
    BankSession.objects.create(user=user, token_hash=hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
                               expires_at=timezone.now() + timedelta(days=30))
    return reply(request, data=[{**user_data(user), "session_token": raw_token}], action=action)


@csrf_exempt
def dt_logout(request):
    data, error = method_post(request, "logout")
    if error: return error
    user, error = authenticated_user(request, data.get("account_id"), data.get("action", "logout"))
    if error: return error
    token = request.headers.get("Authorization", "")[7:].strip()
    digest = hashlib.sha256(token.encode("utf-8")).hexdigest()
    BankSession.objects.filter(user=user, token_hash=digest, revoked_at__isnull=True).update(revoked_at=timezone.now())
    return reply(request, data=[{"logged_out": True}], action=data.get("action", "logout"))


@csrf_exempt
def dt_account(request):
    data, error = method_post(request, "account")
    if error: return error
    action = data.get("action", "")
    if action != "getAccountNumber" or not required(data, "account_id"):
        return fail(request, 1003, "Дансны хүсэлт буруу байна.", action)
    _, auth_error = authenticated_user(request, data["account_id"], action)
    if auth_error: return auth_error
    user = User.objects.filter(pk=data["account_id"]).first()
    if not user: return fail(request, 1004, "Хэрэглэгч олдсонгүй.", action, 404)
    try:
        account = ensure_bank_account(user)
    except Exception as exc:
        return db_error(request, action, exc)
    return reply(request, data=[account_data(account)], action=action)


@csrf_exempt
def dt_user(request):
    data, error = method_post(request, "user")
    if error: return error
    action = data.get("action", "getUser")
    _, auth_error = authenticated_user(request, data.get("account_id"), action)
    if auth_error: return auth_error
    user = User.objects.filter(pk=data.get("account_id")).first()
    if not user: return fail(request, 1004, "Хэрэглэгч олдсонгүй.", action, 404)
    return reply(request, data=[user_data(user)], action=action)


@csrf_exempt
def dt_update_user(request):
    data, error = method_post(request, "updateUser")
    if error: return error
    action = data.get("action", "updateUser")
    if not required(data, "account_id", "firstname", "lastname"):
        return fail(request, 1003, "Нэр болон овгийг бөглөнө үү.", action)
    _, auth_error = authenticated_user(request, data["account_id"], action)
    if auth_error: return auth_error
    user = User.objects.filter(pk=data["account_id"]).first()
    if not user: return fail(request, 1004, "Хэрэглэгч олдсонгүй.", action, 404)
    user.firstname = str(data["firstname"]).strip()
    user.lastname = str(data["lastname"]).strip()
    user.save(update_fields=["firstname", "lastname"])
    return reply(request, data=[user_data(user)], action=action)


@csrf_protect
def dt_status(request):
    data, error = method_post(request, "userStatus")
    if error: return error
    action = data.get("action", "userStatus")
    if not request.user.is_authenticated or not request.user.is_staff:
        return fail(request, 1007, "Энэ үйлдлийг зөвхөн ажилтан хийх эрхтэй.", action, 403)
    if not required(data, "account_id", "status") or data["status"] not in {"active", "suspended", "banned"}:
        return fail(request, 1003, "Хэрэглэгчийн төлөв буруу байна.", action)
    count = User.objects.filter(pk=data["account_id"]).update(status=data["status"])
    if not count: return fail(request, 1004, "Хэрэглэгч олдсонгүй.", action, 404)
    return reply(request, data=[{"account_id": data["account_id"], "status": data["status"]}], action=action)


@csrf_exempt
def dt_statement(request):
    data, error = method_post(request, "get_account_statement")
    if error: return error
    action = data.get("action", "get_account_statement")
    if not required(data, "account_id", "account_number"):
        return fail(request, 1003, "Дансны мэдээлэл дутуу байна.", action)
    _, auth_error = authenticated_user(request, data["account_id"], action)
    if auth_error: return auth_error
    account = Account.objects.filter(account_id=data["account_id"], account_number=str(data["account_number"])).first()
    if not account: return fail(request, 1004, "Данс олдсонгүй.", action, 404)
    items = Transaction.objects.filter(account=account).select_related("account")[:500]
    return reply(request, data=[transaction_data(item) for item in items], action=action)


@csrf_exempt
def dt_transaction(request):
    data, error = method_post(request, "transaction")
    if error: return error
    action = data.get("action", "transfer")
    if action not in {"transfer", "createTransfer", "sendMoney"}:
        return fail(request, 1005, "Дэмжигдээгүй гүйлгээний төрөл байна.", action)
    if not required(data, "account_id", "account_number", "recipient_account_number", "amount"):
        return fail(request, 1003, "Шилжүүлгийн мэдээллээ бүрэн оруулна уу.", action)
    user, auth_error = authenticated_user(request, data["account_id"], action)
    if auth_error: return auth_error
    try:
        amount = Decimal(str(data["amount"])).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    except (InvalidOperation, ValueError):
        return fail(request, 1003, "Гүйлгээний дүн буруу байна.", action)
    if amount <= 0 or amount != Decimal(str(data["amount"])):
        return fail(request, 1003, "Дүнг 0-ээс их, 2 хүртэл орны нарийвчлалтай оруулна уу.", action)
    description = str(data.get("description", "")).strip()[:240]
    try:
        with transaction.atomic():
            accounts = list(Account.objects.select_for_update().filter(
                Q(account_id=data["account_id"], account_number=str(data["account_number"])) |
                Q(account_number=str(data["recipient_account_number"]))
            ).order_by("account_number"))
            sender = next((item for item in accounts if item.account_id == user.pk), None)
            receiver = next((item for item in accounts if item.account_number == str(data["recipient_account_number"])), None)
            if not sender: return fail(request, 1004, "Таны данс олдсонгүй.", action, 404)
            if not receiver: return fail(request, 1004, "Хүлээн авагчийн данс олдсонгүй.", action, 404)
            if sender.pk == receiver.pk: return fail(request, 1005, "Өөрийн данс руу шилжүүлэх боломжгүй.", action)
            if sender.currency != receiver.currency: return fail(request, 1005, "Өөр валютын данс руу одоогоор шилжүүлэх боломжгүй.", action)
            if sender.balance < amount: return fail(request, 1005, "Дансны үлдэгдэл хүрэлцэхгүй байна.", action)
            daily_limit = Decimal(getattr(settings, "BANK_DAILY_TRANSFER_LIMIT", "100000000.00"))
            used_today = Transaction.objects.filter(account=sender, transaction_type__in=("transfer_out", "qr_payment_out"),
                created_at__date=timezone.localdate()).aggregate(total=Sum("amount"))["total"] or Decimal("0.00")
            if used_today + amount > daily_limit:
                return fail(request, 1005, f"Өдрийн {daily_limit:,.0f} ₮ шилжүүлгийн лимит хэтэрлээ.", action)
            sender.balance -= amount
            receiver.balance += amount
            sender.save(update_fields=["balance"])
            receiver.save(update_fields=["balance"])
            debit = Transaction.objects.create(account=sender, counterparty_account_number=receiver.account_number,
                amount=amount, currency=sender.currency, transaction_type="transfer_out", status="completed",
                description=description or "Данс хоорондын шилжүүлэг", balance=sender.balance)
            Transaction.objects.create(account=receiver, counterparty_account_number=sender.account_number,
                amount=amount, currency=receiver.currency, transaction_type="transfer_in", status="completed",
                description=description or "Данс хоорондын шилжүүлэг", balance=receiver.balance)
        return reply(request, data=[{**transaction_data(debit), "recipient_name": f"{receiver.account.firstname} {receiver.account.lastname}"}], action=action)
    except Exception as exc:
        return db_error(request, action, exc)


@csrf_exempt
def dt_username(request):
    data, error = method_post(request, "getUserName")
    if error: return error
    action = data.get("action", "getUserName")
    if not required(data, "account_id", "account_number"):
        return fail(request, 1003, "Дансны дугаар оруулна уу.", action)
    _, auth_error = authenticated_user(request, data["account_id"], action)
    if auth_error: return auth_error
    account = Account.objects.select_related("account").filter(account_number=str(data["account_number"])).first()
    if not account: return fail(request, 1004, "Данс олдсонгүй.", action, 404)
    return reply(request, data=[{"account_number": account.account_number,
                                 "fullname": f"{account.account.firstname} {account.account.lastname}"}], action=action)


@csrf_exempt
def dt_change_password(request):
    data, error = method_post(request, "changePassword")
    if error: return error
    action = data.get("action", "changePassword")
    if not required(data, "account_id", "old_password", "new_password"):
        return fail(request, 1003, "Одоогийн болон шинэ нууц үгээ оруулна уу.", action)
    _, auth_error = authenticated_user(request, data["account_id"], action)
    if auth_error: return auth_error
    digest = password_hash(data["new_password"])
    user = User.objects.filter(pk=data["account_id"]).first()
    if not user: return fail(request, 1004, "Хэрэглэгч олдсонгүй.", action, 404)
    if not check_client_password(user, str(data["old_password"])):
        return fail(request, 1007, "Одоогийн нууц үг буруу байна.", action, 401)
    if not digest: return fail(request, 1003, "Шинэ нууц үгийн формат буруу байна.", action)
    user.passwordhash = digest
    user.save(update_fields=["passwordhash"])
    current_token = request.headers.get("Authorization", "")[7:].strip()
    current_hash = hashlib.sha256(current_token.encode("utf-8")).hexdigest()
    BankSession.objects.filter(user=user, revoked_at__isnull=True).exclude(token_hash=current_hash).update(revoked_at=timezone.now())
    return reply(request, data=[{"account_id": user.pk, "message": "Нууц үг шинэчлэгдлээ."}], action=action)


@csrf_exempt
def dt_forgot_password(request):
    data, error = method_post(request, "forgotPassword")
    if error: return error
    action = data.get("action", "forgotPassword")
    if not required(data, "email"): return fail(request, 1003, "И-мэйл оруулна уу.", action)
    user = User.objects.filter(email=str(data["email"]).strip().lower(), status="active").first()
    # Keep the response neutral so the endpoint does not reveal registered emails.
    if not user: return reply(request, data=[{"email": str(data["email"]).strip().lower()}], action=action)
    code = f"{secrets.randbelow(1_000_000):06d}"
    PasswordResetCode.objects.filter(user=user, used_at__isnull=True).update(used_at=timezone.now())
    PasswordResetCode.objects.create(user=user, code_hash=make_password(code), expires_at=timezone.now() + timedelta(minutes=15))
    if not settings.DEBUG:
        try:
            send_mail("Нууц үг сэргээх код", f"Таны баталгаажуулах код: {code}", None, [user.email], fail_silently=False)
        except Exception:
            return fail(request, 1006, "Баталгаажуулах и-мэйл илгээж чадсангүй.", action, 503)
    result = {"email": user.email}
    if settings.DEBUG:
        result["development_code"] = code
    return reply(request, data=[result], action=action)


@csrf_exempt
def dt_verify_user(request):
    data, error = method_post(request, "verifyUser")
    if error: return error
    action = data.get("action", "verifyUser")
    if not required(data, "reset_code"): return fail(request, 1003, "Баталгаажуулах код оруулна уу.", action)
    candidates = PasswordResetCode.objects.filter(used_at__isnull=True, expires_at__gt=timezone.now()).order_by("-created_at")[:20]
    reset = next((item for item in candidates if check_password(str(data["reset_code"]), item.code_hash)), None)
    if not reset:
        return fail(request, 1007, "Код буруу эсвэл хугацаа дууссан байна.", action, 400)
    reset.verified_at = timezone.now()
    reset.save(update_fields=["verified_at"])
    return reply(request, data=[{"account_id": reset.user_id, "email": reset.user.email, "verified": True}], action=action)


@csrf_exempt
def dt_new_password(request):
    data, error = method_post(request, "newPassword")
    if error: return error
    action = data.get("action", "newPassword")
    if not required(data, "account_id", "reset_code", "new_password"):
        return fail(request, 1003, "Баталгаажуулах код болон шинэ нууц үгээ оруулна уу.", action)
    digest = password_hash(data["new_password"])
    if not digest: return fail(request, 1003, "Нууц үгийн формат буруу байна.", action)
    reset = PasswordResetCode.objects.filter(user_id=data["account_id"], used_at__isnull=True,
        verified_at__isnull=False, expires_at__gt=timezone.now()).select_related("user").order_by("-created_at").first()
    if not reset or not check_password(str(data["reset_code"]), reset.code_hash):
        return fail(request, 1007, "Баталгаажуулах код хүчингүй байна.", action, 401)
    reset.user.passwordhash = digest
    reset.user.save(update_fields=["passwordhash"])
    BankSession.objects.filter(user=reset.user, revoked_at__isnull=True).update(revoked_at=timezone.now())
    reset.used_at = timezone.now()
    reset.save(update_fields=["used_at"])
    return reply(request, data=[{"account_id": reset.user_id, "message": "Нууц үг шинэчлэгдлээ."}], action=action)


@csrf_exempt
def dt_saved_recipients(request):
    data, error = method_post(request, "savedRecipients")
    if error: return error
    action = data.get("action", "list")
    owner = User.objects.filter(pk=data.get("account_id")).first()
    if not owner: return fail(request, 1004, "Хэрэглэгч олдсонгүй.", action, 404)
    _, auth_error = authenticated_user(request, owner.pk, action)
    if auth_error: return auth_error
    if action == "list":
        rows = SavedRecipient.objects.filter(owner=owner)
        result = [{"id": row.pk, "account_number": row.account_number, "label": row.label} for row in rows]
        return reply(request, data=result, action=action)
    if action == "add":
        if not required(data, "account_number", "label"):
            return fail(request, 1003, "Хүлээн авагчийн данс, нэрийг оруулна уу.", action)
        number = str(data["account_number"]).strip()
        recipient = Account.objects.select_related("account").filter(account_number=number).first()
        if not recipient: return fail(request, 1004, "Хүлээн авагчийн данс олдсонгүй.", action, 404)
        if recipient.account_id == owner.pk: return fail(request, 1005, "Өөрийн дансыг хадгалах боломжгүй.", action)
        row, _ = SavedRecipient.objects.update_or_create(owner=owner, account_number=number,
            defaults={"label": str(data["label"]).strip()[:80]})
        return reply(request, data=[{"id": row.pk, "account_number": row.account_number, "label": row.label}], action=action)
    if action == "delete" and required(data, "id"):
        count, _ = SavedRecipient.objects.filter(pk=data["id"], owner=owner).delete()
        if not count: return fail(request, 1004, "Хадгалсан хүлээн авагч олдсонгүй.", action, 404)
        return reply(request, data=[{"deleted": True}], action=action)
    return fail(request, 1005, "Үйлдэл буруу байна.", action)


@csrf_exempt
def dt_qr(request):
    data, error = method_post(request, "createQR")
    if error: return error
    action = data.get("action", "createQR")
    if action in {"getQRDetails", "payQR"}:
        if not required(data, "account_id", "qr_token"):
            return fail(request, 1003, "Данс болон QR нэхэмжлэлийн token шаардлагатай.", action)
        user, auth_error = authenticated_user(request, data["account_id"], action)
        if auth_error: return auth_error
        qr_token_hash = hashlib.sha256(str(data["qr_token"]).encode("utf-8")).hexdigest()
        if action == "getQRDetails":
            invoice = QRCode.objects.select_related("account", "account__account").filter(token_hash=qr_token_hash).first()
            if not invoice: return fail(request, 1004, "QR нэхэмжлэл олдсонгүй.", action, 404)
            return reply(request, data=[{"invoice_id": invoice.pk, "qr_token": data["qr_token"], "amount": str(invoice.amount),
                "description": invoice.description,
                "recipient_name": f"{invoice.account.account.firstname} {invoice.account.account.lastname}",
                "currency": invoice.account.currency, "is_paid": invoice.is_paid,
                "can_pay": invoice.account.account_id != user.pk,
                "created_at": invoice.created_at.isoformat()}], action=action)
        try:
            with transaction.atomic():
                invoice = QRCode.objects.select_for_update().select_related("account").filter(token_hash=qr_token_hash).first()
                if not invoice: return fail(request, 1004, "QR нэхэмжлэл олдсонгүй.", action, 404)
                if invoice.is_paid: return fail(request, 1005, "Энэ QR нэхэмжлэл аль хэдийн төлөгдсөн байна.", action)
                accounts = list(Account.objects.select_for_update().filter(
                    account_id__in=(user.pk, invoice.account_id)
                ).order_by("account_id"))
                payer = next((item for item in accounts if item.account_id == user.pk), None)
                receiver = next((item for item in accounts if item.account_id == invoice.account_id), None)
                if not payer: return fail(request, 1004, "Төлбөр төлөх данс олдсонгүй.", action, 404)
                if payer.pk == receiver.pk: return fail(request, 1005, "Өөрийн үүсгэсэн нэхэмжлэлийг төлөх боломжгүй.", action)
                if payer.currency != receiver.currency: return fail(request, 1005, "Өөр валютын дансаар төлөх боломжгүй.", action)
                amount = invoice.amount
                if payer.balance < amount: return fail(request, 1005, "Дансны үлдэгдэл хүрэлцэхгүй байна.", action)
                daily_limit = Decimal(getattr(settings, "BANK_DAILY_TRANSFER_LIMIT", "100000000.00"))
                used_today = Transaction.objects.filter(account=payer, transaction_type__in=("transfer_out", "qr_payment_out"),
                    created_at__date=timezone.localdate()).aggregate(total=Sum("amount"))["total"] or Decimal("0.00")
                if used_today + amount > daily_limit:
                    return fail(request, 1005, f"Өдрийн {daily_limit:,.0f} ₮ шилжүүлгийн лимит хэтэрлээ.", action)
                payer.balance -= amount
                receiver.balance += amount
                payer.save(update_fields=["balance"])
                receiver.save(update_fields=["balance"])
                description = invoice.description or f"QR нэхэмжлэл #{invoice.pk}"
                debit = Transaction.objects.create(account=payer, counterparty_account_number=receiver.account_number,
                    amount=amount, currency=payer.currency, transaction_type="qr_payment_out", status="completed",
                    description=description[:240], balance=payer.balance)
                Transaction.objects.create(account=receiver, counterparty_account_number=payer.account_number,
                    amount=amount, currency=receiver.currency, transaction_type="qr_payment_in", status="completed",
                    description=description[:240], balance=receiver.balance)
                invoice.is_paid = True
                invoice.paid_at = timezone.now()
                invoice.save(update_fields=["is_paid", "paid_at"])
            return reply(request, data=[{**transaction_data(debit), "recipient_name": f"{receiver.account.firstname} {receiver.account.lastname}",
                "qr_id": invoice.pk}], action=action)
        except Exception as exc:
            return db_error(request, action, exc)
    if not required(data, "account_id", "account_token", "amount"):
        return fail(request, 1003, "Нэвтрэх мэдээлэл, дансны токен, дүнг оруулна уу.", action)
    try:
        raw_amount = Decimal(str(data["amount"]))
        amount = raw_amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    except (InvalidOperation, ValueError):
        return fail(request, 1003, "Дүн буруу байна.", action)
    account = Account.objects.filter(account_token=data["account_token"]).first()
    if not account: return fail(request, 1004, "Данс олдсонгүй.", action, 404)
    owner, auth_error = authenticated_user(request, data.get("account_id"), action)
    if auth_error: return auth_error
    if account.account_id != owner.pk:
        return fail(request, 1007, "Энэ дансанд QR үүсгэх эрхгүй байна.", action, 403)
    if amount <= 0 or amount != raw_amount: return fail(request, 1003, "Дүн эерэг бөгөөд хоёр орны нарийвчлалтай байна.", action)
    description = str(data.get("description", "")).strip()[:240]
    try:
        import qrcode
        qr_token = secrets.token_urlsafe(32)
        token_hash = hashlib.sha256(qr_token.encode("utf-8")).hexdigest()
        qr = QRCode.objects.create(account=account, amount=amount, description=description,
                                   qr_text="", token_hash=token_hash, is_paid=False, paid_at=None)
        qr_text = f"bank3://invoice/{qr_token}"
        image = qrcode.make(qr_text)
        buffer = BytesIO()
        image.save(buffer, format="PNG")
        encoded = base64.b64encode(buffer.getvalue()).decode("ascii")
    except ImportError:
        return fail(request, 1006, "QR зураг үүсгэх сан суулгагдаагүй байна.", action, 503)
    except Exception as exc:
        if "qr" in locals(): qr.delete()
        return db_error(request, action, exc)
    return reply(request, data=[{"invoice_id": qr.pk, "qr_token": qr_token,
        "amount": str(qr.amount), "description": qr.description,
        "recipient_name": f"{owner.firstname} {owner.lastname}", "currency": account.currency,
        "is_paid": qr.is_paid, "created_at": qr.created_at.isoformat(),
        "qrtext": qr_text, "qr_image": encoded}], action=action)


@csrf_exempt
def dt_support(request):
    data, error = method_post(request, "support")
    if error: return error
    action = data.get("action", "list")
    user, auth_error = authenticated_user(request, data.get("account_id"), action)
    if auth_error: return auth_error
    if action == "list":
        rows = SupportRequest.objects.filter(user=user)[:100]
        return reply(request, data=[{"id": row.pk, "subject": row.subject, "message": row.message,
                                    "status": row.status, "created_at": row.created_at.isoformat()} for row in rows], action=action)
    if action == "create":
        if not required(data, "subject", "message"):
            return fail(request, 1003, "Гарчиг болон хүсэлтээ бичнэ үү.", action)
        subject = str(data["subject"]).strip()
        message = str(data["message"]).strip()
        if not subject or len(subject) > 120 or not message or len(message) > 3000:
            return fail(request, 1003, "Гарчиг 120, хүсэлт 3000 тэмдэгтээс хэтрэхгүй.", action)
        row = SupportRequest.objects.create(user=user, subject=subject, message=message)
        return reply(request, data=[{"id": row.pk, "subject": row.subject, "message": row.message,
                                    "status": row.status, "created_at": row.created_at.isoformat()}], action=action)
    return fail(request, 1005, "Дэмжигдээгүй тусламжийн хүсэлт байна.", action)


@csrf_exempt
def dt_daily_limit(request):
    data, error = method_post(request, "dailyLimit")
    if error: return error
    action = data.get("action", "getDailyLimit")
    user, auth_error = authenticated_user(request, data.get("account_id"), action)
    if auth_error: return auth_error
    account = Account.objects.filter(account=user).first()
    if not account: return fail(request, 1004, "Данс олдсонгүй.", action, 404)
    limit = Decimal(getattr(settings, "BANK_DAILY_TRANSFER_LIMIT", "100000000.00"))
    used = Transaction.objects.filter(account=account, transaction_type__in=("transfer_out", "qr_payment_out"),
        created_at__date=timezone.localdate()).aggregate(total=Sum("amount"))["total"] or Decimal("0.00")
    remaining = max(limit - used, Decimal("0.00"))
    return reply(request, data=[{"limit": str(limit), "used": str(used), "remaining": str(remaining), "currency": account.currency}], action=action)
