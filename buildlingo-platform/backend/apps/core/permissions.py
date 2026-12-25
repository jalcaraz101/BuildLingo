from rest_framework.permissions import BasePermission


class HasRole(BasePermission):
    roles = ()

    def has_permission(self, request, view):
        return bool(request.user.is_authenticated and request.user.role in self.roles)


class IsStudent(HasRole):
    roles = ("student",)


class IsInstructor(HasRole):
    roles = ("instructor",)


class IsAdmin(HasRole):
    roles = ("admin",)
