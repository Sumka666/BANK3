from django.contrib import admin
from django.urls import path

from BankApp import api_views

urlpatterns = [path("admin/", admin.site.urls)]

api_routes = {
    "health": api_views.health,
    "register": api_views.dt_register,
    "login": api_views.dt_login,
    "logins": api_views.dt_login,
    "logout": api_views.dt_logout,
    "account": api_views.dt_account,
    "user": api_views.dt_user,
    "updateuser": api_views.dt_update_user,
    "userstatus": api_views.dt_status,
    "number": api_views.dt_statement,
    "transaction": api_views.dt_transaction,
    "getusername": api_views.dt_username,
    "changepassword": api_views.dt_change_password,
    "forgotpassword": api_views.dt_forgot_password,
    "verifyuser": api_views.dt_verify_user,
    "newpassword": api_views.dt_new_password,
    "savedrecipients": api_views.dt_saved_recipients,
    "qr": api_views.dt_qr,
    "support": api_views.dt_support,
    "limit": api_views.dt_daily_limit,
}

for route, view in api_routes.items():
    urlpatterns.extend((path(f"api/{route}", view), path(f"api/{route}/", view)))
