<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- CMS-managed public imagery references `media_assets.id`; public components resolve signed URLs at render time so expiring URLs are never stored.
- Homepage hero slides and study-track presentation live in versioned `cms_pages.blocks`; programme catalogue truth remains in `programs` and `faculties`.
