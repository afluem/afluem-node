# Security policy

Report vulnerabilities privately: open the repository's **Security** tab
and choose **Report a vulnerability**. Include the package version, the
runtime and its version, and the steps to reproduce.

Only the latest release receives fixes. Each release is published to npm
with provenance; verify it with:

```
npm audit signatures
```

The SDK sends the API key only in the `Authorization` header of requests
to the base URL you configure, and never logs it. Keep the key and the
webhook signing secret in environment variables or a secret store, not in
source code.
