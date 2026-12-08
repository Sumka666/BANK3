import hashlib
import json

from django.test import TestCase, override_settings

from BankApp.models import Account, Transaction


@override_settings(DEBUG=True, BANK_DEMO_OPENING_BALANCE="1000000.00",
                   EMAIL_BACKEND="django.core.mail.backends.console.EmailBackend")
class BankApiTests(TestCase):
    def post_json(self, path, body, token=None):
        headers = {"HTTP_AUTHORIZATION": f"Bearer {token}"} if token else {}
        return self.client.post(path, data=json.dumps(body), content_type="application/json", **headers)

    def register_and_login(self, email, firstname):
        password_digest = hashlib.sha256("test-password-123".encode()).hexdigest()
        response = self.post_json("/api/register/", {
            "action": "register", "email": email, "firstname": firstname, "lastname": "Test",
            "passwordhash": password_digest,
        })
        self.assertEqual(response.status_code, 200, response.content)
        user_id = response.json()["data"][0]["account_id"]
        response = self.post_json("/api/login/", {"action": "login", "email": email, "passwordhash": password_digest})
        self.assertEqual(response.status_code, 200, response.content)
        return user_id, response.json()["data"][0]["session_token"], password_digest

    def test_register_login_and_account_lookup_requires_session(self):
        user_id, token, _ = self.register_and_login("one@example.com", "One")
        denied = self.post_json("/api/account/", {"action": "getAccountNumber", "account_id": user_id})
        self.assertEqual(denied.status_code, 401)
        response = self.post_json("/api/account/", {"action": "getAccountNumber", "account_id": user_id}, token)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["data"][0]["balance"], "1000000.00")
        lookup = self.post_json("/api/getusername/", {
            "action": "getUserName", "account_id": user_id,
            "account_number": response.json()["data"][0]["account_number"],
        }, token)
        self.assertEqual(lookup.status_code, 200)
        self.assertEqual(lookup.json()["data"][0]["fullname"], "One Test")

    def test_register_accepts_post_without_trailing_slash(self):
        password_digest = hashlib.sha256("test-password-123".encode()).hexdigest()
        response = self.post_json("/api/register", {
            "action": "register", "email": "no-slash@example.com", "firstname": "NoSlash",
            "lastname": "Test", "passwordhash": password_digest,
        })
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["dataSize"], 1)

    def test_transfer_updates_both_accounts_and_statements(self):
        sender_id, sender_token, _ = self.register_and_login("sender@example.com", "Sender")
        receiver_id, receiver_token, _ = self.register_and_login("receiver@example.com", "Receiver")
        sender = Account.objects.get(account_id=sender_id)
        receiver = Account.objects.get(account_id=receiver_id)
        response = self.post_json("/api/transaction/", {
            "action": "transfer", "account_id": sender_id, "account_number": sender.account_number,
            "recipient_account_number": receiver.account_number, "amount": "125.50", "description": "Test transfer",
        }, sender_token)
        self.assertEqual(response.status_code, 200, response.content)
        sender.refresh_from_db(); receiver.refresh_from_db()
        self.assertEqual(str(sender.balance), "999874.50")
        self.assertEqual(str(receiver.balance), "1000125.50")
        self.assertEqual(Transaction.objects.count(), 4)
        limit = self.post_json("/api/limit/", {"action": "getDailyLimit", "account_id": sender_id}, sender_token)
        self.assertEqual(limit.status_code, 200)
        self.assertEqual(limit.json()["data"][0]["remaining"], "999874.50")
        statement = self.post_json("/api/number/", {
            "action": "get_account_statement", "account_id": receiver_id,
            "account_number": receiver.account_number,
        }, receiver_token)
        self.assertEqual(statement.status_code, 200)
        self.assertEqual(statement.json()["data"][0]["transaction_type"], "transfer_in")

    def test_transfer_rejects_insufficient_funds_without_mutating_balances(self):
        sender_id, sender_token, _ = self.register_and_login("poor@example.com", "Poor")
        receiver_id, _, _ = self.register_and_login("rich@example.com", "Rich")
        sender = Account.objects.get(account_id=sender_id)
        receiver = Account.objects.get(account_id=receiver_id)
        response = self.post_json("/api/transaction/", {
            "action": "transfer", "account_id": sender_id, "account_number": sender.account_number,
            "recipient_account_number": receiver.account_number, "amount": "2000000",
        }, sender_token)
        self.assertEqual(response.status_code, 400)
        sender.refresh_from_db(); receiver.refresh_from_db()
        self.assertEqual(str(sender.balance), "1000000.00")
        self.assertEqual(str(receiver.balance), "1000000.00")

    def test_missing_legacy_account_is_created_on_account_lookup(self):
        user_id, token, _ = self.register_and_login("legacy@example.com", "Legacy")
        Account.objects.filter(account_id=user_id).delete()
        response = self.post_json("/api/account/", {"action": "getAccountNumber", "account_id": user_id}, token)
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["data"][0]["account_id"], user_id)
        self.assertTrue(Account.objects.filter(account_id=user_id).exists())

    def test_saved_recipient_and_password_reset_flow(self):
        owner_id, token, _ = self.register_and_login("owner@example.com", "Owner")
        other_id, _, _ = self.register_and_login("other@example.com", "Other")
        recipient = Account.objects.get(account_id=other_id)
        response = self.post_json("/api/savedrecipients/", {
            "action": "add", "account_id": owner_id, "account_number": recipient.account_number, "label": "Other Test",
        }, token)
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["data"][0]["label"], "Other Test")

        response = self.post_json("/api/forgotpassword/", {"action": "forgotPassword", "email": "owner@example.com"})
        self.assertEqual(response.status_code, 200, response.content)
        code = response.json()["data"][0]["development_code"]
        response = self.post_json("/api/verifyuser/", {"action": "verifyUser", "reset_code": code})
        self.assertEqual(response.status_code, 200, response.content)
        self.assertTrue(response.json()["data"][0]["verified"])

        new_digest = hashlib.sha256("new-password-456".encode()).hexdigest()
        response = self.post_json("/api/newpassword/", {
            "action": "newPassword", "account_id": owner_id, "reset_code": code, "new_password": new_digest,
        })
        self.assertEqual(response.status_code, 200, response.content)
        login = self.post_json("/api/login/", {
            "action": "login", "email": "owner@example.com", "passwordhash": new_digest,
        })
        self.assertEqual(login.status_code, 200)

    def test_qr_and_support_are_saved_for_the_signed_in_user(self):
        user_id, token, _ = self.register_and_login("services@example.com", "Services")
        account = Account.objects.get(account_id=user_id)
        qr = self.post_json("/api/qr/", {
            "action": "createQR", "account_id": user_id, "account_token": account.account_token,
            "amount": "5000", "description": "Invoice 1",
        }, token)
        self.assertEqual(qr.status_code, 200, qr.content)
        qr_data = qr.json()["data"][0]
        self.assertTrue(qr_data["qr_image"])
        self.assertTrue(qr_data["qr_token"])
        self.assertTrue(qr_data["qrtext"].endswith(qr_data["qr_token"]))

        payer_id, payer_token, _ = self.register_and_login("payer@example.com", "Payer")
        details = self.post_json("/api/qr/", {
            "action": "getQRDetails", "account_id": payer_id, "qr_token": qr_data["qr_token"],
        }, payer_token)
        self.assertEqual(details.status_code, 200, details.content)
        invoice = details.json()["data"][0]
        self.assertEqual(invoice["amount"], "5000.00")
        self.assertNotIn("account_number", invoice)

        payment = self.post_json("/api/qr/", {
            "action": "payQR", "account_id": payer_id, "qr_token": qr_data["qr_token"],
        }, payer_token)
        self.assertEqual(payment.status_code, 200, payment.content)
        self.assertEqual(payment.json()["data"][0]["amount"], "5000.00")

        ticket = self.post_json("/api/support/", {
            "action": "create", "account_id": user_id, "subject": "Test issue", "message": "Please help.",
        }, token)
        self.assertEqual(ticket.status_code, 200, ticket.content)
        self.assertEqual(ticket.json()["data"][0]["status"], "open")
        history = self.post_json("/api/support/", {"action": "list", "account_id": user_id}, token)
        self.assertEqual(len(history.json()["data"]), 1)
