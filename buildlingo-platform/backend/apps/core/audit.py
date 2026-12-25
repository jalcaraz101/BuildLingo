import ipaddress

from rest_framework.throttling import BaseThrottle

from .models import AuditLog


def record(request, action, target=None, **metadata):
    # Reuses DRF's NUM_PROXIES handling so clients cannot spoof the logged address.
    address = BaseThrottle().get_ident(request)
    try:
        address = str(ipaddress.ip_address(address))
    except ValueError:
        address = None
    return AuditLog.objects.create(
        actor=request.user if request.user.is_authenticated else None,
        action=action,
        target_type=target._meta.model_name if target is not None else "",
        target_id=str(target.pk) if target is not None else "",
        metadata=metadata,
        ip_address=address,
    )
