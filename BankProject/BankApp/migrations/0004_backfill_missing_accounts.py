from django.db import migrations


def create_missing_accounts(apps, schema_editor):
    User = apps.get_model("BankApp", "User")
    Account = apps.get_model("BankApp", "Account")
    database = schema_editor.connection.alias
    for user_id in User.objects.using(database).values_list("account_id", flat=True).iterator():
        Account.objects.using(database).get_or_create(account_id=user_id)


class Migration(migrations.Migration):
    dependencies = [("BankApp", "0003_supportrequest")]

    operations = [migrations.RunPython(create_missing_accounts, migrations.RunPython.noop)]
