# Register a user and keep the returned token.
POST {{host}}/api/users
{
  "user": {
    "username": "art_{{uid}}",
    "email": "art_{{uid}}@test.com",
    "password": "password123",
    "role": "author"
  }
}
HTTP 201
[Captures]
token: jsonpath "$.user.token"

# Create an article with the temporary tag-list representation.
POST {{host}}/api/articles
Authorization: Token {{token}}
{
  "article": {
    "title": "Test Article {{uid}}",
    "description": "Test description",
    "body": "Test body content",
    "tagList": ["d_{{uid}}", "t_{{uid}}"]
  }
}
HTTP 201
[Asserts]
jsonpath "$.article.title" == "Test Article {{uid}}"
jsonpath "$.article.slug" isString
jsonpath "$.article.description" == "Test description"
jsonpath "$.article.body" == "Test body content"
jsonpath "$.article.tagList[0]" == "d_{{uid}}"
jsonpath "$.article.tagList[1]" == "t_{{uid}}"
jsonpath "$.article.createdAt" matches "^\\d{4}-\\d{2}-\\d{2}T"
jsonpath "$.article.updatedAt" matches "^\\d{4}-\\d{2}-\\d{2}T"
jsonpath "$.article.favorited" == false
jsonpath "$.article.favoritesCount" == 0
jsonpath "$.article.author.username" == "art_{{uid}}"
jsonpath "$.article.author.*" count == 4
[Captures]
slug: jsonpath "$.article.slug"
created_at: jsonpath "$.article.createdAt"
updated_at: jsonpath "$.article.updatedAt"

# Get the article without authentication.
GET {{host}}/api/articles/{{slug}}
HTTP 200
[Asserts]
jsonpath "$.article.title" == "Test Article {{uid}}"
jsonpath "$.article.slug" == "{{slug}}"
jsonpath "$.article.description" == "Test description"
jsonpath "$.article.body" == "Test body content"
jsonpath "$.article.tagList" isList
jsonpath "$.article.*" count == 10

# Update the title and verify that the slug changes with it.
PUT {{host}}/api/articles/{{slug}}
Authorization: Token {{token}}
{
  "article": {
    "title": "Updated Article {{uid}}"
  }
}
HTTP 200
[Asserts]
jsonpath "$.article.title" == "Updated Article {{uid}}"
jsonpath "$.article.slug" != "{{slug}}"
jsonpath "$.article.description" == "Test description"
jsonpath "$.article.body" == "Test body content"
jsonpath "$.article.tagList" count == 2
[Captures]
updated_slug: jsonpath "$.article.slug"

# Update the body and preserve tags when tagList is omitted.
PUT {{host}}/api/articles/{{updated_slug}}
Authorization: Token {{token}}
{
  "article": {
    "body": "Updated body content"
  }
}
HTTP 200
[Asserts]
jsonpath "$.article.body" == "Updated body content"
jsonpath "$.article.tagList" count == 2

# The tags endpoint returns tags registered by article creation.
GET {{host}}/api/tags
HTTP 200
[Asserts]
jsonpath "$.tags" isList
jsonpath "$.tags" contains "d_{{uid}}"
jsonpath "$.tags" contains "t_{{uid}}"

# Delete the article and confirm it is gone.
DELETE {{host}}/api/articles/{{updated_slug}}
Authorization: Token {{token}}
HTTP 204
DELETE {{host}}/api/articles/{{slug}}
Authorization: Token {{token}}
HTTP 204


DELETE {{host}}/api/articles/{{slug}}
Authorization: Token {{token}}
HTTP 204

GET {{host}}/api/articles/{{updated_slug}}
HTTP 404
[Asserts]
jsonpath "$.errors.article[0]" == "not found"
