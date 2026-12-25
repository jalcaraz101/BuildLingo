from apps.accounts.models import User


def visible_students(user):
    """The single definition of which students a staff member may see."""
    students = User.objects.filter(role=User.Role.STUDENT, is_active=True)
    if user.role == User.Role.ADMIN:
        return students
    if user.role == User.Role.INSTRUCTOR:
        return students.filter(instructor_links__instructor=user)
    return students.none()
