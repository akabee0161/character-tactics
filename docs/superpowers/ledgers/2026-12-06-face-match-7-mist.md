PR 7（ミスト）: 計画書は書かず、赤枠のページで範囲を合わせて進めた。ブランチは PR 5・6 と同じ feat/face-match-borg（依頼者の指示で最終レビューは PR 5〜7 を合わせて 1 回）
Ruling: 範囲は ①服の色（紫）②帽子の帯と宝石 のあと、帽子の色をローブと同じ紫に、ローブの飾り（ベルト・裾・襟元）、ウエストの形（依頼者の指示、2026-12-06）。③つばの裏の青は不要（依頼者）。④髪は直さない（髪は最初から部品 hair/mist に分かれていて、片側にしか見えないのは杖と手の重なり順の結果。依頼者「髪を部品に分ければ隠れているだけだと分かる」）
Ruling: ローブ（cloth/robe）・帽子（head/witch）は杖の敵 3 体と共有なので、複製して専用の部品 cloth/mist・head/mist を作った。色は新しい用途の色（robe_violet_*・hat_violet_*・hat_band・hat_gem・robe_trim・robe_buckle）と色見本（violet_robe_*・violet_hat_shadow・gem_blue）。敵の絵は変えていない（compose --check と sheet の書き出しで確かめた）
色（測定済み。HARD 0）: ローブ・帽子の明 #8468b8 / 中 #6a4c9c、帽子の暗 #4c3a80（ローブの中と dE 10.7。#54408a は dE 7.3 で WARN だったので替えた）、金 #c09030、バックル #f0d878、宝石 #3f90e0
Ruling: ローブの飾りは全身絵の候補 2 を参考にした（ベルトと飾りだけ。スカート丈は参考にしない。依頼者）。全身絵の候補は Modal で 8 枚作り（local/rounds/20261206_061250、採用・取り込みはしていない）、顔との不一致を表にして並べた。ミストの source/fullbody.png は無いまま
Ruling: ウエストは、ベルトの行（y20）とその上の行で芯の腰と同じ 6 画素に細くし、下は 1 行ごとに片側 1 画素ずつ広げた。変化は小さい（芯の腰が 6 画素で、下向きでは髪が両脇を覆う）。依頼者はこの形でよいとした。ベルトより下の広がりを大きくする案は直さない
途中の失敗: ローブの飾りの文字 K・J が帽子の部品の文字とぶつかって compose が止まった。T・U に付け替えて直した
確認: validate・compose --check・unit_rules 全項目・check_colors（0 failed）・ground_check・unit-view（ミストのかぶり最大 0）・npm test（1383 件）・forge の unittest（824 件）・build が通った。杖の敵 3 体の compose --check も通った。書き出しで変わったのは mist-map.png だけ。tools/export.py を最後まで流すと、敵のシート（enemy_build の出力）が build/ に無いと言って止まるので、build/sheets/mist.png を assets/images/mist-map.png に写した（敵の PNG は変わらない）
