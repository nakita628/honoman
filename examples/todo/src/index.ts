// The smallest app Honoman can be tried on: todos kept in memory, no database and no
// server. `hono request` builds and loads this file for every request, so each request sees
// the two todos below and nothing an earlier request created.
import { zValidator } from '@hono/zod-validator'
import { Hono } from 'hono'
import { z } from 'zod'

type Todo = {
  readonly id: string
  readonly title: string
  readonly completed: boolean
}

const todos: readonly Todo[] = [
  { id: '1', title: 'Write a Hono middleware', completed: false },
  { id: '2', title: 'Read the Hono docs', completed: true },
]

const TodoParam = z.object({
  id: z.string().regex(/^\d+$/u).meta({ description: 'The id of a todo', example: '1' }),
})

const NewTodo = z.object({
  title: z.string().min(1).max(100).describe('What there is to do'),
  completed: z.boolean().default(false),
})

const TodoQuery = z.object({
  completed: z
    .enum(['true', 'false'])
    .optional()
    .describe('Only the todos that are, or are not, done'),
  limit: z.coerce.number().int().min(1).max(100).default(20),
})

const todoApi = new Hono()
  .get('/', zValidator('query', TodoQuery), (c) => {
    const { completed, limit } = c.req.valid('query')
    const listed =
      completed === undefined
        ? todos
        : todos.filter((todo) => todo.completed === (completed === 'true'))
    return c.json(listed.slice(0, limit))
  })
  .post('/', zValidator('json', NewTodo), (c) => {
    const { title, completed } = c.req.valid('json')
    return c.json({ id: String(todos.length + 1), title, completed }, 201)
  })
  .get('/:id', zValidator('param', TodoParam), (c) => {
    const { id } = c.req.valid('param')
    const todo = todos.find((candidate) => candidate.id === id)
    return todo ? c.json(todo) : c.json({ message: 'Todo not found' }, 404)
  })
  .delete('/:id', zValidator('param', TodoParam), (c) => c.body(null, 204))

const app = new Hono()

app.use('/api/*', async (c, next) => {
  // oxlint-disable-next-line node/callback-return -- `next` runs the rest of the middleware chain; the header is set once it has answered
  await next()
  c.header('X-Example', 'todo')
})

app.get('/', (c) => c.text('Honoman example'))

app.route('/api/todos', todoApi)

// oxlint-disable-next-line import/no-default-export -- `hono request` reads the app from the default export
export default app
