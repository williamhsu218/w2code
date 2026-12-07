# Diagnostics

w2code disables product analytics delivery. Runtime logs, resource diagnostics and manually configured OpenTelemetry export are independent of product usage collection. Session and provider usage views continue to use local or provider-supplied data.

The server keeps the analytics interface so orchestration and older clients can continue to report their normal events without making an external analytics request.
