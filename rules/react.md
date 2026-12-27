# React

## One component or hook per file

- Each file holds exactly one React component.
- A hook file holds exactly one React hook.
- Do not define extra components inline (even small ones) or extra exported
  hooks next to the main one. Move each to its own file.
- Tiny non-exported helpers (pure functions, constants, types) that only serve
  the file's component or hook may stay in the file.

## Split into folders

When a component grows sub-components, hooks, or helpers, turn it into a
folder instead of a long file:

```text
UserCard/
  UserCard.tsx                # the component
  UserCardHeader.tsx          # sub-component
  UserCardActions.tsx         # sub-component
  hooks/
    useUserCardState.ts       # hook
  UserCard.types.ts           # types
  UserCard.constants.ts       # constants
  index.ts                    # re-exports UserCard
```

- Name the file after the component or hook it contains.
- The folder's `index.ts` exposes only the public component. Siblings import
  from the folder, not from its inner files.
- Keep sub-components private to the folder that owns them. If two folders
  need one, promote it to its own folder at the shared level.
- Put every hook in a `hooks/` folder next to the component or provider that
  owns it, even when there is only one hook. Shared cross-feature hooks go in
  the top-level `hooks/` folder.
