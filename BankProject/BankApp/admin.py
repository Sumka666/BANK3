from django.contrib import admin

from BankApp.models import Account, BankSession, PasswordResetCode, QRCode, SavedRecipient, SupportRequest, Transaction, User


@admin.register(User)
class BankUserAdmin(admin.ModelAdmin):
    list_display = ("account_id", "email", "firstname", "lastname", "status", "created_at")
    search_fields = ("email", "firstname", "lastname")
    list_filter = ("status",)
    readonly_fields = ("created_at",)


@admin.register(Account)
class AccountAdmin(admin.ModelAdmin):
    list_display = ("account_id", "account_number", "balance", "currency", "created_at")
    search_fields = ("account_number", "account__email")
    readonly_fields = ("account_token", "created_at")


@admin.register(Transaction)
class TransactionAdmin(admin.ModelAdmin):
    list_display = ("id", "account", "transaction_type", "amount", "currency", "status", "created_at")
    list_filter = ("transaction_type", "status", "currency")
    search_fields = ("account__account__email", "description", "counterparty_account_number")
    readonly_fields = tuple(field.name for field in Transaction._meta.fields)


@admin.register(SupportRequest)
class SupportRequestAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "subject", "status", "created_at")
    list_filter = ("status", "created_at")
    search_fields = ("user__email", "subject", "message")
    list_editable = ("status",)


admin.site.register((BankSession, PasswordResetCode, QRCode, SavedRecipient))
