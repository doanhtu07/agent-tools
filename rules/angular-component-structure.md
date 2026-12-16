# Angular Component Structure

Organize component class members with `// MARK:` section comments, in the order
below. Skip any section that does not apply — never reorder to fill gaps.

## Order

1. **Stores** — injected provider/store references (`inject(...)`, derived store
   fields).
2. **Imports** — class fields that re-expose imported functions/constants to the
   template (e.g. `readonly getTestId = getTestId`).
3. **Constants** — static, component-defined values exposed to the template
   (e.g. a `statusKeys` lookup `as const`).
4. **Inputs** — `input()` signals.
5. **Outputs** — `output()` emitters.
6. **MobX selectors** — `mobxSelector(...)` bindings.
7. **View children** — `viewChild()` / `viewChildren()` references.
8. **States** — local `signal()`/`computed()` component state.
9. _(Component-specific sections)_ — any focused sections a given component
   needs (e.g. `Virtualizer`, `Measured layout`, `Scrolling`). Place them after
   States and before Lifecycle.
10. **Lifecycle** — the `constructor`, lifecycle hooks, and the effects/`afterNextRender`
    registered within them.
11. **Actions** — event handlers and methods invoked from the template or by
    other methods.

## Template

```ts
@Component({
  selector: 'ask-example',
  standalone: true,
  imports: [],
  templateUrl: './example.component.html',
  styleUrl: './example.component.css',
})
export class ExampleComponent {
  // MARK: Stores

  private readonly provider = inject(AskCopartProviderService)
  private readonly someStore = this.provider.store.someStore

  // MARK: Imports

  readonly getTestId = getTestId

  // MARK: Constants

  readonly statusKeys = { sent: 'example.status-sent' } as const

  // MARK: Inputs

  readonly label = input('Default')

  // MARK: Outputs

  readonly closed = output<void>()

  // MARK: MobX selectors

  readonly isConnected = mobxSelector(() => this.someStore.isConnected)

  // MARK: View children

  readonly input = viewChild<ElementRef<HTMLInputElement>>('input')

  // MARK: States

  readonly isOpen = signal(false)

  // MARK: Lifecycle

  constructor() {
    // MARK: Effect - <what it does>
    effect(() => {
      // ...
    })
  }

  // MARK: Actions

  handleClose(): void {
    this.closed.emit()
  }
}
```

## Rules

1. Each effect or lifecycle registration inside the constructor gets its own
   nested `// MARK: Effect - <description>` (or `// MARK: Mount - <description>`)
   comment describing what it does.
2. Keep a blank line after each `// MARK:` heading.
3. Every component is a folder holding exactly three files, named after the
   folder: `<name>.component.ts`, `<name>.component.html` and
   `<name>.component.css`. Reference them with `templateUrl` and `styleUrl` -
   never inline `template`/`styles`. The one exception is a small SVG icon
   component (under `components/svgs/`), which may be a single `.ts` file with an
   inline template and no separate `.html`/`.css`.
4. Split a component into child components (each in its own folder, following
   rule 3) rather than letting one file grow. Nest children under the parent's
   folder when only the parent uses them. Component CSS is encapsulated, so a
   child carries its own styles.
