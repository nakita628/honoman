<h1 id="honomanexample-todo">@honoman/example-todo</h1>

> Scroll down for code samples, example requests and responses. Select a language for code samples from the tabs above or the mobile navigation menu.

<h1 id="honomanexample-todo-default">Default</h1>

## getIndex

<a id="opIdgetIndex"></a>

> Code samples

```bash
hono request \
  -X GET \
  -P / \
  src/index.ts
```

`GET /`

<h3 id="getindex-responses">Responses</h3>

| Status | Meaning | Description | Schema |
| ------ | ------- | ----------- | ------ |
| 200    | OK      | OK          | None   |

<aside class="success">
This operation does not require authentication
</aside>

## getApiTodos

<a id="opIdgetApiTodos"></a>

> Code samples

```bash
hono request \
  -X GET \
  -P /api/todos \
  -H 'Accept: application/json' \
  src/index.ts
```

`GET /api/todos`

<h3 id="getapitodos-parameters">Parameters</h3>

| Name      | In    | Type    | Required | Description                               |
| --------- | ----- | ------- | -------- | ----------------------------------------- |
| completed | query | string  | false    | Only the todos that are, or are not, done |
| limit     | query | integer | false    | none                                      |

#### Enumerated Values

| Parameter | Value |
| --------- | ----- |
| completed | true  |
| completed | false |

<h3 id="getapitodos-responses">Responses</h3>

| Status | Meaning     | Description | Schema |
| ------ | ----------- | ----------- | ------ |
| 200    | OK          | OK          | None   |
| 400    | Bad Request | Bad Request | None   |

<aside class="success">
This operation does not require authentication
</aside>

## postApiTodos

<a id="opIdpostApiTodos"></a>

> Code samples

```bash
hono request \
  -X POST \
  -P /api/todos \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json' \
  -d '{
    "title": "string",
    "completed": false
  }' \
  src/index.ts
```

`POST /api/todos`

> Body parameter

```json
{
  "title": "string",
  "completed": false
}
```

<h3 id="postapitodos-parameters">Parameters</h3>

| Name        | In   | Type    | Required | Description         |
| ----------- | ---- | ------- | -------- | ------------------- |
| body        | body | object  | true     | none                |
| » title     | body | string  | true     | What there is to do |
| » completed | body | boolean | false    | none                |

<h3 id="postapitodos-responses">Responses</h3>

| Status | Meaning     | Description | Schema |
| ------ | ----------- | ----------- | ------ |
| 201    | Created     | Created     | None   |
| 400    | Bad Request | Bad Request | None   |

<aside class="success">
This operation does not require authentication
</aside>

## getApiTodosId

<a id="opIdgetApiTodosId"></a>

> Code samples

```bash
hono request \
  -X GET \
  -P /api/todos/1 \
  -H 'Accept: application/json' \
  src/index.ts
```

`GET /api/todos/{id}`

<h3 id="getapitodosid-parameters">Parameters</h3>

| Name | In   | Type   | Required | Description      |
| ---- | ---- | ------ | -------- | ---------------- |
| id   | path | string | true     | The id of a todo |

> Example responses

> 404 Response

```json
{
  "message": "Todo not found"
}
```

<h3 id="getapitodosid-responses">Responses</h3>

| Status | Meaning     | Description | Schema |
| ------ | ----------- | ----------- | ------ |
| 200    | OK          | OK          | None   |
| 400    | Bad Request | Bad Request | None   |
| 404    | Not Found   | Not Found   | None   |

<aside class="success">
This operation does not require authentication
</aside>

## deleteApiTodosId

<a id="opIddeleteApiTodosId"></a>

> Code samples

```bash
hono request \
  -X DELETE \
  -P /api/todos/1 \
  -H 'Accept: application/json' \
  src/index.ts
```

`DELETE /api/todos/{id}`

<h3 id="deleteapitodosid-parameters">Parameters</h3>

| Name | In   | Type   | Required | Description      |
| ---- | ---- | ------ | -------- | ---------------- |
| id   | path | string | true     | The id of a todo |

<h3 id="deleteapitodosid-responses">Responses</h3>

| Status | Meaning     | Description | Schema |
| ------ | ----------- | ----------- | ------ |
| 204    | No Content  | No Content  | None   |
| 400    | Bad Request | Bad Request | None   |

<aside class="success">
This operation does not require authentication
</aside>
