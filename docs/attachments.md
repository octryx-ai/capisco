# Attachments

Files hang on an **owner record**: a conversation entry, an ontology object, or a kind a module registers. A file has
no rights of its own; whoever may read the owner reads its files, whoever may write the owner attaches files.

## Owner kinds

| Kind | Reference | Read | Attach |
|---|---|---|---|
| `conversation-entry` | entry id | the entry is visible to the reader (see [conversations.md](conversations.md)): the team reads all, an external participant files of public entries only | the team; an external participant only to their own public message |
| `ontology-object` | `workspace:type:id` | the object opens for the reader in that workspace | same as read |

## Downloads

Content is never served to a session directly. A client first asks for a link:

1. `POST /api/blobs/{id}/link` checks the owner's read right and returns
   `{"url": "/api/blobs/download?token=...", "expiresAt": ...}`.
2. `GET /api/blobs/download?token=...` returns the file. The token is signed (HMAC), names one file and the user, and
   expires after `app.attachments.token-seconds` (default 300). It needs no sign-in, so a plain link or a new tab
   works; a changed, foreign or expired token is refused.

The conversation entries provider puts such links into each row's `attachments`, made for the reader at read time.

Every download is sent with `X-Content-Type-Options: nosniff`, `Content-Security-Policy: sandbox` and
`Cache-Control: private, no-store`. Only PNG, JPEG, GIF and WebP whose declared type matches the extension may show
inline (`?inline=true` when the link is made); everything else, HTML, SVG and scripts above all, is a forced download
as `application/octet-stream`.

## Upload rules

- `POST /api/blobs` (multipart: `ownerKind`, `ownerRef`, `file`, optional `pageId`).
- Size limit `app.attachments.max-bytes` (default 25 MB); empty files are refused.
- File names are normalised: the last path segment only, Unicode NFC, no control, bidi or reserved characters
  (`<>:"|?*`), no leading dots, reserved device names prefixed with `_`, at most 150 characters with the extension
  kept.
- A SHA-256 of the content is stored; the media type is the one sent, reduced to type and subtype.
- Delete (`DELETE /api/blobs/{id}`) needs the write right on the owner and is allowed to the uploader and
  administrators.

## Quarantine

Each file has a scan status: `UNSCANNED`, `CLEAN` or `QUARANTINED`. A quarantined file is never served, also not
with a token issued before. With `app.attachments.require-scan=true` only `CLEAN` files are served, so unscanned
files wait for a scanner. Administrators (or a scanner module) set the status with
`PUT /api/blobs/{id}/scan-status` and `{"status": "QUARANTINED"}`.

## Storage

| Property | Default | Meaning |
|---|---|---|
| `app.attachments.storage` | `database` | `database` (table `stored_blob_content`) or `filesystem` |
| `app.attachments.path` | | directory for `filesystem`; required there, never a system directory |
| `app.attachments.max-bytes` | `26214400` | largest file |
| `app.attachments.token-seconds` | `300` | lifetime of a download link (10 to 3600) |
| `app.attachments.token-key` | JWT secret | key of the download tokens; every instance must share it |
| `app.attachments.require-scan` | `false` | serve only files marked `CLEAN` |

File-system content lives below the directory under random keys (`ab/abcdef...`); a key from outside is refused,
so a file name can never become a path. Switching storage applies to new files; existing files are read from the
storage named on their row.
