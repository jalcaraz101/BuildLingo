# Load testing

**Only test systems you own, with throwaway data.** Large tests on AWS cost money and need planning.

```bash
# 1. On the target: a disposable database, and limits raised because all users share one address.
export ALLOW_LOAD_TEST_DATA=yes
export THROTTLE_ANON=1000000/min THROTTLE_USER=1000000/min THROTTLE_AUTH=1000000/min THROTTLE_LOGIN_ACCOUNT=1000000/hour
python manage.py seed_load_test --students 2000

# 2. From this folder's parent:
backend/.venv/bin/locust -f load-testing/locustfile.py --headless \
  --host http://localhost:8021 --load-profile 100 --csv load-testing/results/100
```

| Profile | Length | Status |
|---|---|---|
| `smoke` (10 users) | 30 s | |
| `100` | 1 min | Run on a laptop |
| `1000` | 9 min | Run on a laptop |
| `10000` | 17 min | Not run |
| `50000` | 30 min | Not run |
| `100000` | 40 min | Not run |
| `500000` | 90 min | Not run. The app needs redesign first; see CAPACITY_PLANNING.md |

One Locust process handles roughly 1,000 to 5,000 of these users. For more, run several machines:

```bash
locust -f load-testing/locustfile.py --master --expect-workers 10 --headless --host https://… --load-profile 50000
locust -f load-testing/locustfile.py --worker --processes -1 --master-host MASTER-ADDRESS
```

Set `LOAD_TEST_ACCOUNTS` to the number of accounts you created. Results are recorded in
[CAPACITY_PLANNING.md](../documentation/CAPACITY_PLANNING.md).

Every simulated person signs in while the test ramps up, so large profiles begin with an unusually
heavy sign-in load. Judge capacity from the steady period at the end.
