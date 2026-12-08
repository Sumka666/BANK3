import secrets
import string

from django.conf import settings
from django.db import models
from django.utils import timezone


def new_account_number():
    return "50" + "".join(secrets.choice(string.digits) for _ in range(10))


def new_account_token():
    return secrets.token_urlsafe(24)


class User(models.Model):
    account_id = models.AutoField(primary_key=True)
    email = models.EmailField(unique=True)
    passwordhash = models.CharField(max_length=128)
    firstname = models.CharField(max_length=100)
    lastname = models.CharField(max_length=100)
    status = models.CharField(max_length=16, default="active")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "users"

    def __str__(self):
        return f"{self.firstname} {self.lastname} ({self.email})"


class Account(models.Model):
    account = models.OneToOneField(User, primary_key=True, on_delete=models.CASCADE, related_name="bank_account")
    account_number = models.CharField(max_length=12, unique=True, default=new_account_number)
    account_token = models.CharField(max_length=48, unique=True, default=new_account_token)
    balance = models.DecimalField(max_digits=18, decimal_places=2, default=0)
    currency = models.CharField(max_length=3, default="MNT")
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "accounts"


class Transaction(models.Model):
    account = models.ForeignKey(Account, on_delete=models.CASCADE, related_name="transactions")
    counterparty_account_number = models.CharField(max_length=12, blank=True, default="")
    amount = models.DecimalField(max_digits=18, decimal_places=2)
    currency = models.CharField(max_length=3, default="MNT")
    transaction_type = models.CharField(max_length=32)
    status = models.CharField(max_length=16, default="completed")
    description = models.CharField(max_length=240, blank=True, default="")
    balance = models.DecimalField(max_digits=18, decimal_places=2)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "transactions"
        ordering = ("-created_at", "-id")


class SavedRecipient(models.Model):
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name="saved_recipients")
    account_number = models.CharField(max_length=12)
    label = models.CharField(max_length=80)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "saved_recipients"
        constraints = [models.UniqueConstraint(fields=("owner", "account_number"), name="unique_saved_recipient")]
        ordering = ("label", "id")


class PasswordResetCode(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="password_reset_codes")
    code_hash = models.CharField(max_length=128)
    expires_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)
    verified_at = models.DateTimeField(null=True, blank=True)
    used_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "password_reset_codes"


class BankSession(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="bank_sessions")
    token_hash = models.CharField(max_length=64, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "bank_sessions"


class QRCode(models.Model):
    account = models.ForeignKey(Account, on_delete=models.CASCADE, related_name="qr_codes")
    amount = models.DecimalField(max_digits=18, decimal_places=2)
    description = models.CharField(max_length=240, blank=True, default="")
    qr_text = models.TextField()
    token_hash = models.CharField(max_length=64, unique=True, null=True, blank=True)
    is_paid = models.BooleanField(default=False)
    paid_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "qr_codes"


class SupportRequest(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="support_requests")
    subject = models.CharField(max_length=120)
    message = models.TextField(max_length=3000)
    status = models.CharField(max_length=16, default="open")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "support_requests"
        ordering = ("-created_at",)
