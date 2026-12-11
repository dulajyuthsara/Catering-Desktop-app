# 0008. A name on every record, and sign-in only if wanted
Status: Accepted as provisional. PC-15 is still open with the client
Date: 2026-12-08

**Context:** SR 5: "a simple login is optional and only needed if the client asks for it". The activity log still needs a name.

**Decision:** Staff choose their name when the program starts. It is a label and not proof of identity. Settings can switch on passwords, hashed with scrypt and a salt for each person. Business calls are then refused in the main process until someone signs in. A recovery code is shown once when sign-in is switched on. There are no roles, because nobody asked for them (PC-19).

**Consequences:** Without sign-in, the log shows who was *selected*. The guides say this plainly.

**Verification:** Sign-in, lock-out and recovery tests.
