---
"contentsgarten": patch
---

`PUT /page` now returns `perf` timings for each save step, and uses the GitHub username from the auth token (when present) instead of looking it up through the GitHub API.
