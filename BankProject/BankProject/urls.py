from django.contrib import admin
from django.urls import path

from BankApp import api_views

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", api_views.health),
    path("api/register/", api_views.dt_register),
    path("api/login/", api_views.dt_login),
    path("api/logins/", api_views.dt_login),
    path("api/logout/", api_views.dt_logout),
    path("api/account/", api_views.dt_account),
    path("api/user/", api_views.dt_user),
    path("api/updateuser/", api_views.dt_update_user),
    path("api/userstatus/", api_views.dt_status),
    path("api/number/", api_views.dt_statement),
    path("api/transaction/", api_views.dt_transaction),
    path("api/getusername/", api_views.dt_username),
    path("api/changepassword/", api_views.dt_change_password),
    path("api/forgotpassword/", api_views.dt_forgot_password),
    path("api/verifyuser/", api_views.dt_verify_user),
    path("api/newpassword/", api_views.dt_new_password),
    path("api/savedrecipients/", api_views.dt_saved_recipients),
    path("api/qr/", api_views.dt_qr),
    path("api/support/", api_views.dt_support),
    path("api/limit/", api_views.dt_daily_limit),
]
