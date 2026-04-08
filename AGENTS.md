Guidelines when working in this codebase:
    - ALWAYS CHECK to see if something is open on port `3000` before building the project unless directly asked to do so as this will break the development server that may be running.
    - When doing dependancy installs, always use elevated permissions.
    - When you make changes to the codebase, always update the markfown files if its appropriate. Do not over fill the markdown files, only update info already there.
    - Prefer existing shared helpers, utilities, serializers, validators, and config parsing logic over duplicating code in routes, components, or scripts.
    - If a shared helper does not exist but the logic is reusable or repeated, add or extend a small shared helper in the appropriate place instead of copying the implementation into one file.