from celery import shared_task
from django.core.mail import send_mail
from django.core.management import call_command


@shared_task(autoretry_for=(OSError,), retry_backoff=True, retry_kwargs={"max_retries": 5})
def send_email(subject, body, recipient):
    send_mail(subject, body, None, [recipient])


@shared_task
def clear_expired_sessions():
    call_command("clearsessions")
