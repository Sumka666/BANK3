from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("BankApp", "0005_qrcode_is_paid_qrcode_paid_at")]

    operations = [
        migrations.AddField(
            model_name="qrcode",
            name="token_hash",
            field=models.CharField(blank=True, max_length=64, null=True, unique=True),
        ),
    ]
