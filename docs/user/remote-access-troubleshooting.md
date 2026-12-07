# Remote access troubleshooting

## Check the host

Keep the host awake and confirm W2 Code is running and accessible on that machine.

## Check the route

- For LAN, turn on **Network access** on the host and confirm the devices can reach one another.
- For Tailscale, check that both devices are in the same tailnet and that its access rules permit the connection. For an HTTPS address, check that MagicDNS and certificates are enabled.

## Pair again

Open the host URL in the client. Create a new pairing link if the previous link was used or expired, or if the client still has an old relay address saved.

See [Remote access](./remote-access.md) for the setup steps and how to revoke a session.
