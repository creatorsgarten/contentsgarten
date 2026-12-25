---
"contentsgarten": patch
---

Fixed the generated OpenAPI specification having no parameters and empty response schemas. This broke when zod was upgraded to version 4, which `zod-to-json-schema` does not support.
