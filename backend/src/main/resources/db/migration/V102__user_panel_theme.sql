-- Light/dark choice for the merchant panel, kept on the account so every device opens the panel the same way.
-- Null until the user picks one: the panel then moves a choice remembered in the browser onto the account once.
alter table users
    add column panel_theme varchar(10)
        constraint users_panel_theme_check check (panel_theme in ('LIGHT', 'DARK', 'SYSTEM'));
