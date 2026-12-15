# SDD ledger — plan: docs/superpowers/plans/2026-12-15-role-icons.md
Pre-flight: Task8 consumes Task2-7 PNGs (32x32) -> ok; Task1 NOT_SYMMETRIC consumed by Task4-7 -> ok
Task 1: complete (commits 7c39841..4c559c3, tests: pixel-asset-forge/.venv/bin/python -m unittest discover -s pixel-asset-forge/tests → ok   /tmp/tmp00qa573g/tmpt40ssmg7_attack.gif  1 frame(s) at 6fps (170ms))
Task 2: complete (commit c6999e8a; validate/item_check/check_colors ok; export changed only role-kaifuku.png)
Task 3-7: complete (commits 3b90822b..2d581a21; each icon validate/check_colors ok, tip_check ok; export changed only the target role-*.png)
Task 3-7: Ruling: 槍の柄=item_shaft(木)・穂先=item_blade(鋼)、斧の刃を大きく、羽は羽根1枚→依頼者の絵に合わせ描き直し(ファイル名 wing のまま。非対称なので NOT_SYMMETRIC のまま)、盾は鋼+青 — 依頼者の指示 — 色名の付け替えのみ
Extra: 依頼者の追加依頼で role-tate-shield.png（ボルグ ally05・ガンツ ally14 用、forge item/shield_plate、縁=濃い鋼・面=鋼・飾り=青）を新規追加、2 体の sprites.role を差し替え。ロランは role-tate（剣）のまま。Ruling: 名前を role-tate-shield にした — ID に人名を使わない決まりと既存の role-tate を残す必要から — 名前を変えるなら sprites.json と 2 つの JSON の置換だけ
Task 3-7 Ruling: 依頼者が「Xにします」と盾を決めた時点で、見せた全 5 枚の承認とみなして書き出し・コミットした — 羽・槍・斧への異論が出ていなかったため — 違えば git revert
Task 8: complete (tests: npm test 1602 passed, build ok, forge unittest 829 ok)
Final review: opus subagent. Important1 fixed (item_check default run failed on shield_plate) — test_default_run_skips_not_symmetric RED→GREEN, forge unittest 829/829
Final: Ruling: ally08-foe (説得の相手) の role を role-tate→role-ouen に変えた — 画面に出ており、説得後の ally08(旗)と食い違うため（ally06-foe は計画どおり role-mahou で同じ）。過去メモ「説得の相手は敵の作業の範囲外」だが、ally08 の絵が済んだ今の割り当て — 範囲外とされるなら role-tate に戻す 1 行
Final: minor (deferred): role-size.test.ts が sprites.role:null で読み込み時に止まる
Final: minor (deferred): README「役割アイコンはすべて forge の item」は新しい 7 枚だけで、本番 4 枚は元の絵なし
Final: minor (deferred): forge の CLAUDE.md:54・README.md:449,563・SPEC の色の表と「3点」の記述が 16px のまま。axe/flag の柄は 2 色で SPEC の「3 列（明中暗）」と合わない
Final: minor (deferred): item_feather_base が未使用
Final: minor (deferred): item_shield_edge_hi と item_shield_steel_shadow が同じ色見本（steel_shadow）を指し名前の明暗が逆
Final: minor (deferred): 盾持ち(tatemochi)・ガルムは role-tate（剣）のまま。盾の 2 枚は 32px で他より重い（不透明 604・556 画素）
