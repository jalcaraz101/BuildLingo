# Implementation checklist

Last updated 2026-12-24.

## Done

- [x] Audit the original app
- [x] Requirements and traceability matrix
- [x] Import all 1,422 cards, 15 languages, artwork, lessons, conversations, and missions
- [x] Accounts, roles, and permissions enforced by the API
- [x] All original learning tools
- [x] Student portal: progress, assignments, feedback
- [x] Instructor portal: roster, analytics, assignments, feedback, reports, handouts
- [x] Admin portal: accounts, rosters, cards, site, sections, audit log, exports
- [x] Backend, component, browser, and accessibility tests
- [x] Load test on a laptop at 100 and 1,000 users
- [x] Dockerfile, Compose, Heroku, Terraform, and CI files
- [x] AWS and Heroku designs, costs, and capacity estimates

## Written but not run

- [ ] Docker image and Compose stack
- [ ] CI workflow
- [ ] Terraform plan and apply
- [ ] Heroku release
- [ ] Load tests above 1,000 users, which need staging and several load generators

## Needed before real students

- [ ] Multi-factor sign-in for staff
- [ ] Email confirmation, or invitation-only registration
- [ ] Retention periods and a privacy notice
- [ ] An independent security review
- [ ] Speech and microphone checks on real iPhones and Android phones
- [ ] A fluent speaker's review of translations used for safety topics

## Later

- [ ] Translate the new screens
- [ ] Named classes
- [ ] Offline use
