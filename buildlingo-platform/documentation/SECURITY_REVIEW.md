# Security review

This is a developer's review of the code and configuration. It is not an independent penetration test
or a legal review, and it does not claim compliance with FERPA, COPPA, GDPR, or any other rule.

## Controls

| Area | Control | Verified by |
|---|---|---|
| Passwords | Scrypt; at least 10 characters; common passwords rejected | `test_register_rejects_weak_passwords` |
| Sessions | HttpOnly, SameSite, Secure cookies; 14 days; other sessions end when a password changes | `test_password_change_requires_the_current_one_and_ends_other_sessions` |
| Disabled accounts | Lose access on their next request | `test_disabled_user_loses_access_immediately` |
| Guessing passwords | Limits per address and per account | `test_auth_endpoints_are_rate_limited` |
| Account discovery | Sign-in and reset responses don't reveal whether an email exists | `test_login_failures_look_the_same`, `test_password_reset_does_not_reveal_accounts` |
| Roles | Checked on every endpoint; new endpoints require sign-in by default | `test_only_admins_reach_admin_endpoints`, `test_students_cannot_reach_instructor_endpoints` |
| Student privacy | Instructors see only their roster; other records return "not found" | `test_instructor_only_sees_their_roster`, `test_access_ends_when_removed_from_roster` |
| Raising your own role | Role and email can't be changed through a profile | `test_profile_update_cannot_change_role_or_email` |
| CSRF | Required on every change, including sign-in | `test_anonymous_auth_posts_require_csrf`, `test_signed_in_writes_require_csrf` |
| SQL injection | Django queries only; search wildcards are escaped | `test_search_treats_wildcards_literally` |
| Cross-site scripting | React escaping; no raw HTML anywhere; scripts only from our own origin | `test_responses_carry_security_headers_and_request_id` |
| Uploads | Admins only; 5 MB and 40 megapixel limits; re-encoded, which removes hidden data | `test_image_upload_is_validated_and_reencoded` |
| Spreadsheet formulas | Neutralized in every CSV | `test_report_neutralizes_spreadsheet_formulas` |
| Framing, content type, HTTPS | Denied framing, `nosniff`, HTTPS redirect, HSTS | `manage.py check --deploy` |
| Redis encryption | Certificates verified. Celery's client would otherwise skip this silently | Checked by hand |
| Audit | Staff sign-ins and admin changes | `test_staff_sign_in_is_audited` |
| Secrets | Environment only; production refuses to start with a weak key | |

## Known risks

| Risk | Severity | Recommendation |
|---|---|---|
| No multi-factor sign-in for admins and instructors | **High before real student data** | Add it, or single sign-on, before launch |
| New accounts don't have to confirm their email | Medium | Someone can register another person's address. Add confirmation, or close registration and invite students |
| Failed attempts can lock one account's sign-in for up to an hour | Medium | Accepted: it stops guessing. Password reset still works |
| The `/django-admin/` sign-in page is public. Only superusers can enter, but it doesn't have the app's rate limits | Medium | Limit it by network, or remove it from production |
| Rate limits stop when Redis is down | Low | Accepted so that learners aren't locked out. The AWS firewall still limits traffic |
| CSP allows images from any HTTPS site | Low | Needed for images that admins link to |
| Heroku's Redis certificate can't be verified | Low | Heroku uses self-signed certificates |
| Pillow CVE-2026-137940, no fixed release on 2026-12-24 | Not reachable | Needs a TIFF and `ImageMath`; the app accepts no TIFFs and never uses it. CI ignores this one ID; remove the exception once fixed |

`npm audit` found no known vulnerabilities in production packages on 2026-12-24. `pip-audit` found
only the Pillow issue above.

## Privacy

- Stored about a person: name, email, languages, learning activity, and, for staff actions, IP address.
- Voices are never recorded or stored. A browser may send audio to its own speech service, and the
  interpreter says so.
- Text goes to Google Translate only when a person follows that link.
- If anyone under 18 will use this, or a school or public funding is involved, get legal advice first.

## Five-click admin

With `FIVE_CLICK_ADMIN_EMAIL` set, clicking the logo five times opens that admin account **without a
password**. The owner asked for this. It is on in development settings and off in production.

Anyone who can reach the site can use it, and an admin can change all content and read every student's
name, email, and progress. **Before real students sign up on a public address, leave it unset.** Five
clicks then lead to the admin sign-in, which is remembered for 14 days on that device. Each use is
recorded in the audit log.

## Interpreter text

Sentences are translated by a model on BuildLingo's own server. They are not stored, logged, or sent to
another company. "Open Google Translate" appears only when that fails, and sends text only if tapped.
