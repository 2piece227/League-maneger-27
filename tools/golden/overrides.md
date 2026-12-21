# 덮어쓰기 표 (tools/golden/overrides.js · 정답지 3판)

함수 이름 · 만든 파일 → 덮은 파일 · v3 경기에서 부른 횟수

주의: 횟수 0이어도 다른 파일이 감싸면서 원래 함수를 잡아 두고 부르는 경우(예: kit3.js가 감싼 Sim2.act)는 세지 못한다. 지우기 전에 확인할 것

## 덮어쓴 함수 45개

| 함수 | 파일 (만든 → 덮은 순) | 부름 |
|---|---|---|
| CStats.load | champstats.js → patch.js | 0 |
| Champs3.as | champs3.js → kit3.js | 13630 |
| Kit3.add | kit3.js → kits3/fghij.js | 4373 |
| Kits.tick | kits.js → engine2.js | 7231 |
| Sim.create | matchsim.js → vision.js → spells.js → engine2.js → patch.js | 3 |
| Sim.crisis | matchsim.js → commentary3.js | 4 |
| Sim.csGive | waves.js → engine2.js | 32286 |
| Sim.decide | matchsim.js → vision.js → skills.js → engine2.js | 722 |
| Sim.decideRecalls | matchsim.js → objcall.js | 722 |
| Sim.encounter | matchsim.js → engine2.js | 3615 |
| Sim.fightAt | matchsim.js → engine2.js | 212 |
| Sim.fightEnd | matchsim.js → commentary2.js | 135 |
| Sim.fightTick | matchsim.js → spells.js → engine2.js | 7234 |
| Sim.filler | matchsim.js → commentary2.js → commentary3.js | 722 |
| Sim.flow | matchsim.js → commentary2.js | 3 |
| Sim.kill | matchsim.js → commentary3.js | 116 |
| Sim.laning | matchsim.js → engine2.js | 249 |
| Sim.line | matchsim.js → commentary2.js → commentary3.js | 506 |
| Sim.objAward | matchsim.js → engine2.js → objcall.js | 31 |
| Sim.objBite | matchsim.js → objcall.js | 868 |
| Sim.objFor | matchsim.js → objcall.js | 11784 |
| Sim.objHit | matchsim.js → engine2.js | 899 |
| Sim.objectives | matchsim.js → objcall.js | 7231 |
| Sim.prio | waves.js → engine2.js | 14735 |
| Sim.refresh | matchsim.js → spells.js | 74769 |
| Sim.say | matchsim.js → commentary2.js | 551 |
| Sim.sayFight | matchsim.js → commentary2.js → commentary3.js | 91 |
| Sim.sayOpen | matchsim.js → commentary3.js | 21 |
| Sim.siegeGo | waves.js → engine2.js | 38458 |
| Sim.skirmish | matchsim.js → engine2.js | 722 |
| Sim.step | matchsim.js → kits.js → spells.js → engine2.js | 7234 |
| Sim.target | matchsim.js → engine2.js | 6569 |
| Sim.tpow | matchsim.js → engine2.js | 5754 |
| Sim.ultReady | matchsim.js → engine2.js | 36 |
| Sim.useUlt | matchsim.js → engine2.js → kit3.js | 2 |
| Sim.wardOn | matchsim.js → vision.js | 53 |
| Sim3.autoTarget | kit3.js → kits3/bcde.js | 14828 |
| Sim3.cast | combat3.js → kit3.js | 2027 |
| Sim3.deal | combat3.js → kit3.js → kits3/wxyz.js | 7579 |
| Sim3.frac | combat3.js → kit3.js → kits3/fghij.js → kits3/mno.js | 23586 |
| Sim3.init | combat3.js → kit3.js | 3 |
| Sim3.kit | combat3.js → kit3.js | 85719 |
| Sim3.oneHit | combat3.js → kit3.js | 3103 |
| Sim3.pre | combat3.js → kit3.js | 7234 |
| Sim3.ready | combat3.js → kit3.js | 41056 |

## v3에서 안 불린 함수 93개

CStats.avg (champstats.js) · CStats.hit (champstats.js) · CStats.load (champstats.js → patch.js) · CStats.speed (champstats.js) · Champs3.formData (champs3.js) · Champs3.formKit (champs3.js) · Champs3.formOk (champs3.js) · Champs3.formTick (champs3.js) · Champs3.has (champs3.js) · Champs3.stealPick (champs3.js) · Kit3.behind (kit3.js) · Kit3.buffLeft (kit3.js) · Kit3.def (kit3.js) · Kit3.faces (kit3.js) · Kit3.has (kit3.js) · Kit3.inBush (kit3.js) · Kit3.inRiver (kit3.js) · Kit3.isWall (kit3.js) · Kit3.max (kit3.js) · Kit3.pickAlly (kit3.js) · Kit3.possess (kit3.js) · Kit3.recastLeft (kit3.js) · Kit3.terrain (kit3.js) · Kit3.ultLeft (kit3.js) · Kit3.unpossess (kit3.js) · Kit3.wallHit (kit3.js) · Kit3.wallNear (kit3.js) · Kits.D (kits.js) · Kits.R (kits.js) · Kits.auto (kits.js) · Kits.blink (kits.js) · Kits.bonusRes (kits.js) · Kits.busy (kits.js) · Kits.cast (kits.js) · Kits.cdOf (kits.js) · Kits.custom (kits.js) · Kits.deal (kits.js) · Kits.def (kits.js) · Kits.fire (kits.js) · Kits.has (kits.js) · Kits.hop (kits.js) · Kits.hot (kits.js) · Kits.kick (kits.js) · Kits.laneCast (kits.js) · Kits.mul (kits.js) · Kits.nm (kits.js) · Kits.on (kits.js) · Kits.over (kits.js) · Kits.rDir (kits.js) · Kits.rank (kits.js) · Kits.ready (kits.js) · Kits.say (kits.js) · Kits.target (kits.js) · Kits.ultOk (kits.js) · Kits.wallBehind (kits.js) · Sim.clock (matchsim.js) · Sim.engage (matchsim.js) · Sim.pickKiller (matchsim.js) · Sim.shift (matchsim.js) · Sim.win (matchsim.js) · Sim2.act (engine2.js) · Sim2.addShield (engine2.js) · Sim2.autoHit (engine2.js) · Sim2.autoTarget (engine2.js) · Sim2.cast (engine2.js) · Sim2.chanTick (engine2.js) · Sim2.choose (engine2.js) · Sim2.exhaust (engine2.js) · Sim2.fightTick (engine2.js) · Sim2.frac (engine2.js) · Sim2.hitP (engine2.js) · Sim2.ignite (engine2.js) · Sim2.laneTick (engine2.js) · Sim2.laneTickOld (engine2.js) · Sim2.ready (engine2.js) · Sim2.slay (engine2.js) · Sim2.value (engine2.js) · Sim3.azirDir (combat3.js) · Sim3.beta (combat3.js) · Sim3.displace (combat3.js) · Sim3.exhaust (combat3.js) · Sim3.hook (combat3.js) · Sim3.pref (combat3.js) · Sim3.setPref (combat3.js) · Skills.cast (skills.js) · Skills.dodge (skills.js) · Spells.initUlt (spells.js) · Spells.post (spells.js) · Spells.pre (spells.js) · Spells.reach (spells.js) · Spells.skill (spells.js) · Spells.ultName (spells.js) · Vision.near (vision.js)

## 전체 491개

| 함수 | 파일 | 부름 |
|---|---|---|
| CStats.avg | champstats.js | 0 |
| CStats.cd | champstats.js | 101199 |
| CStats.cost | champstats.js | 110094 |
| CStats.grow | champstats.js | 77764 |
| CStats.hit | champstats.js | 0 |
| CStats.load | champstats.js → patch.js | 0 |
| CStats.mark | champstats.js | 846 |
| CStats.now | champstats.js | 639845 |
| CStats.nowKey | champstats.js | 846 |
| CStats.of | champstats.js | 406579 |
| CStats.ohOn | champstats.js | 908 |
| CStats.range | champstats.js | 30 |
| CStats.rankOf | champstats.js | 269061 |
| CStats.same | champstats.js | 639815 |
| CStats.shield | champstats.js | 832 |
| CStats.skillDmg | champstats.js | 62221 |
| CStats.speed | champstats.js | 0 |
| Champs3.as | champs3.js → kit3.js | 13630 |
| Champs3.formData | champs3.js | 0 |
| Champs3.formKit | champs3.js | 0 |
| Champs3.formOk | champs3.js | 0 |
| Champs3.formTick | champs3.js | 0 |
| Champs3.has | champs3.js | 0 |
| Champs3.init | champs3.js | 3 |
| Champs3.patch | champs3.js | 5669 |
| Champs3.stealPick | champs3.js | 0 |
| Items3.T | items3.js | 36172 |
| Items3.base | items3.js | 179 |
| Items3.cd | items3.js | 704 |
| Items3.dot | items3.js | 213 |
| Items3.has | items3.js | 245465 |
| Items3.ranged | items3.js | 101 |
| Items3.set | items3.js | 245465 |
| JunglePet.stage | skills.js | 1734 |
| JunglePet.tick | skills.js | 722 |
| Kit3.P | kit3.js | 150542 |
| Kit3.add | kit3.js → kits3/fghij.js | 4373 |
| Kit3.addMark | kit3.js | 605 |
| Kit3.addStk | kit3.js | 894 |
| Kit3.addX | kit3.js | 41 |
| Kit3.ammoCd | kit3.js | 145 |
| Kit3.amt | kit3.js | 9104 |
| Kit3.behind | kit3.js | 0 |
| Kit3.blocked | kit3.js | 184 |
| Kit3.buffLeft | kit3.js | 0 |
| Kit3.canAct | kit3.js | 286193 |
| Kit3.cast | kit3.js | 2027 |
| Kit3.cast0 | kit3.js | 2027 |
| Kit3.castCount | kit3.js | 7231 |
| Kit3.castMarks | kit3.js | 2027 |
| Kit3.cdOf | kit3.js | 46555 |
| Kit3.choose | kit3.js | 16991 |
| Kit3.clear | kit3.js | 295 |
| Kit3.dash | kit3.js | 214 |
| Kit3.data | kit3.js | 9104 |
| Kit3.def | kit3.js | 0 |
| Kit3.estDmg | kit3.js | 4268 |
| Kit3.faces | kit3.js | 0 |
| Kit3.facing | kit3.js | 230 |
| Kit3.farmKit | kit3.js | 32429 |
| Kit3.farmTick | kit3.js | 7231 |
| Kit3.flush | kit3.js | 85449 |
| Kit3.has | kit3.js | 0 |
| Kit3.healAmt | kit3.js | 1837 |
| Kit3.hidden | kit3.js | 50453 |
| Kit3.hitsOf | kit3.js | 4331 |
| Kit3.hurt | kit3.js | 2424 |
| Kit3.inBush | kit3.js | 0 |
| Kit3.inRiver | kit3.js | 0 |
| Kit3.is | kit3.js | 35522 |
| Kit3.isWall | kit3.js | 0 |
| Kit3.kit | kit3.js | 158098 |
| Kit3.later | kit3.js | 1609 |
| Kit3.live | kit3.js | 941670 |
| Kit3.mark | kit3.js | 6672 |
| Kit3.max | kit3.js | 0 |
| Kit3.noTarget | kit3.js | 42275 |
| Kit3.one | kit3.js | 5811 |
| Kit3.oneHit | kit3.js | 3103 |
| Kit3.pickAlly | kit3.js | 0 |
| Kit3.possess | kit3.js | 0 |
| Kit3.push | kit3.js | 85 |
| Kit3.ready | kit3.js | 195000 |
| Kit3.recastLeft | kit3.js | 0 |
| Kit3.run | kit3.js | 7475 |
| Kit3.run0 | kit3.js | 4716 |
| Kit3.scale | kit3.js | 2174 |
| Kit3.setX | kit3.js | 2212 |
| Kit3.share | kit3.js | 2484 |
| Kit3.st | kit3.js | 1189781 |
| Kit3.stat | kit3.js | 36338 |
| Kit3.stk | kit3.js | 5503 |
| Kit3.sub | kit3.js | 18147 |
| Kit3.sum | kit3.js | 425560 |
| Kit3.summon | kit3.js | 226 |
| Kit3.t | kit3.js | 465302 |
| Kit3.takeMark | kit3.js | 127 |
| Kit3.teleOf | kit3.js | 2027 |
| Kit3.terrain | kit3.js | 0 |
| Kit3.ultLeft | kit3.js | 0 |
| Kit3.unitMove | kit3.js | 4350 |
| Kit3.unitTick | kit3.js | 18147 |
| Kit3.unitWalk | kit3.js | 61710 |
| Kit3.unpossess | kit3.js | 0 |
| Kit3.untargetable | kit3.js | 88847 |
| Kit3.value | kit3.js | 19444 |
| Kit3.value0 | kit3.js | 19444 |
| Kit3.valueAtk | kit3.js | 11437 |
| Kit3.valueSup | kit3.js | 1423 |
| Kit3.wallEnds | kit3.js | 184 |
| Kit3.wallHit | kit3.js | 0 |
| Kit3.wallNear | kit3.js | 0 |
| Kit3.who | kit3.js | 635 |
| Kit3.zone | kit3.js | 208 |
| Kit3.zoneAt | kit3.js | 2412 |
| Kit3.zoneTick | kit3.js | 85449 |
| Kits.D | kits.js | 0 |
| Kits.R | kits.js | 0 |
| Kits.allout | kits.js | 708730 |
| Kits.auto | kits.js | 0 |
| Kits.blink | kits.js | 0 |
| Kits.bonusRes | kits.js | 0 |
| Kits.busy | kits.js | 0 |
| Kits.cast | kits.js | 0 |
| Kits.cdOf | kits.js | 0 |
| Kits.clearOf | kits.js | 22001 |
| Kits.custom | kits.js | 0 |
| Kits.deal | kits.js | 0 |
| Kits.def | kits.js | 0 |
| Kits.fire | kits.js | 0 |
| Kits.has | kits.js | 0 |
| Kits.hop | kits.js | 0 |
| Kits.hot | kits.js | 0 |
| Kits.hpCap | kits.js | 8787 |
| Kits.kick | kits.js | 0 |
| Kits.laneCast | kits.js | 0 |
| Kits.mul | kits.js | 0 |
| Kits.nm | kits.js | 0 |
| Kits.on | kits.js | 0 |
| Kits.over | kits.js | 0 |
| Kits.rDir | kits.js | 0 |
| Kits.rank | kits.js | 0 |
| Kits.ready | kits.js | 0 |
| Kits.say | kits.js | 0 |
| Kits.target | kits.js | 0 |
| Kits.tick | kits.js → engine2.js | 7231 |
| Kits.ultOk | kits.js | 0 |
| Kits.vamp | kits.js | 6733 |
| Kits.wallBehind | kits.js | 0 |
| Lines.fill | lines.js | 1115 |
| Lines.text | lines.js | 624 |
| Lines.voice | lines.js | 524 |
| Rift.center | matchsim.js | 12 |
| Rift.init | matchsim.js | 3 |
| Rift.lane | matchsim.js | 101540 |
| Rift.los | matchsim.js | 270601 |
| Rift.nav | matchsim.js | 1 |
| Rift.nodeNear | matchsim.js | 13970 |
| Rift.path | matchsim.js | 7016 |
| Rift.pos | matchsim.js | 1837433 |
| Rift.proj | matchsim.js | 176907 |
| Rift.route | matchsim.js | 6823 |
| Rift.safePath | matchsim.js | 162 |
| Rift.snap | matchsim.js | 166542 |
| Rift.terrain | matchsim.js | 1 |
| Rift.twin | matchsim.js | 31113 |
| Rift.wall | matchsim.js | 72851 |
| Rift.wdist | matchsim.js | 1474 |
| Sim.agr | matchsim.js | 525 |
| Sim.alive | matchsim.js | 315002 |
| Sim.atBase | matchsim.js | 368 |
| Sim.baronCall | matchsim.js | 15334 |
| Sim.baronOn | waves.js | 539446 |
| Sim.before | matchsim.js | 1198 |
| Sim.bounty | matchsim.js | 65 |
| Sim.buffed | waves.js | 101224 |
| Sim.busySet | waves.js | 74554 |
| Sim.buy | matchsim.js | 366 |
| Sim.catchLane | matchsim.js | 800 |
| Sim.clampP | matchsim.js | 161664 |
| Sim.clock | matchsim.js | 0 |
| Sim.cn | matchsim.js | 58 |
| Sim.compTalk | matchsim.js | 3 |
| Sim.create | matchsim.js → vision.js → spells.js → engine2.js → patch.js | 3 |
| Sim.crisis | matchsim.js → commentary3.js | 4 |
| Sim.csGive | waves.js → engine2.js | 32286 |
| Sim.ctOf | waves.js | 1123 |
| Sim.ctl | matchsim.js | 3393 |
| Sim.danger | waves.js | 379449 |
| Sim.decide | matchsim.js → vision.js → skills.js → engine2.js | 722 |
| Sim.decideRecalls | matchsim.js → objcall.js | 722 |
| Sim.defendSpot | matchsim.js | 3175 |
| Sim.dist | matchsim.js | 5430806 |
| Sim.distLane | matchsim.js | 92354 |
| Sim.draftTalk | matchsim.js | 3 |
| Sim.dragPow | matchsim.js | 39926 |
| Sim.elder | matchsim.js | 1197 |
| Sim.encounter | matchsim.js → engine2.js | 3615 |
| Sim.endGame | matchsim.js | 3 |
| Sim.engage | matchsim.js | 0 |
| Sim.execute | waves.js | 1 |
| Sim.fightAt | matchsim.js → engine2.js | 212 |
| Sim.fightEnd | matchsim.js → commentary2.js | 135 |
| Sim.fightTick | matchsim.js → spells.js → engine2.js | 7234 |
| Sim.filler | matchsim.js → commentary2.js → commentary3.js | 722 |
| Sim.finish | matchsim.js | 10521 |
| Sim.flow | matchsim.js → commentary2.js | 3 |
| Sim.form | matchsim.js | 1221 |
| Sim.fountain | matchsim.js | 408328 |
| Sim.free | matchsim.js | 4822 |
| Sim.frontW | waves.js | 187263 |
| Sim.fxT | matchsim.js | 4828 |
| Sim.gainXp | matchsim.js | 24918 |
| Sim.gankHit | matchsim.js | 24 |
| Sim.gate | waves.js | 2019 |
| Sim.gold | matchsim.js | 47894 |
| Sim.groupSpot | matchsim.js | 823 |
| Sim.has | matchsim.js | 11905 |
| Sim.heraldTick | waves.js | 7234 |
| Sim.hit | matchsim.js | 2022 |
| Sim.hpOf | matchsim.js | 14615 |
| Sim.inLane | waves.js | 92085 |
| Sim.inhibTick | waves.js | 7234 |
| Sim.isCarry | matchsim.js | 13481 |
| Sim.joinR | matchsim.js | 4691 |
| Sim.josa | matchsim.js | 449 |
| Sim.jungle | matchsim.js | 446 |
| Sim.kill | matchsim.js → commentary3.js | 116 |
| Sim.kindOf | matchsim.js | 30 |
| Sim.laneFace | matchsim.js | 455 |
| Sim.laneK | waves.js | 2019 |
| Sim.laneKo | matchsim.js | 2149 |
| Sim.laneMate | matchsim.js | 1095 |
| Sim.laneS | waves.js | 20313 |
| Sim.laneSpot | matchsim.js | 20313 |
| Sim.laning | matchsim.js → engine2.js | 249 |
| Sim.lead | matchsim.js | 23944 |
| Sim.levelOf | matchsim.js | 31625 |
| Sim.line | matchsim.js → commentary2.js → commentary3.js | 506 |
| Sim.lt | matchsim.js | 100 |
| Sim.mark | matchsim.js | 74 |
| Sim.min | matchsim.js | 98320 |
| Sim.minNear | waves.js | 188075 |
| Sim.minionXp | matchsim.js | 32286 |
| Sim.near | matchsim.js | 65392 |
| Sim.nextCost | matchsim.js | 3227 |
| Sim.nextPart | matchsim.js | 4740 |
| Sim.objAward | matchsim.js → engine2.js → objcall.js | 31 |
| Sim.objBite | matchsim.js → objcall.js | 868 |
| Sim.objDps | matchsim.js | 1912 |
| Sim.objFor | matchsim.js → objcall.js | 11784 |
| Sim.objGo | matchsim.js | 31 |
| Sim.objHit | matchsim.js → engine2.js | 899 |
| Sim.objNeed | matchsim.js | 1805 |
| Sim.objPri | matchsim.js | 24495 |
| Sim.objUp | matchsim.js | 130643 |
| Sim.objWait | matchsim.js | 2018 |
| Sim.objXp | matchsim.js | 31 |
| Sim.objectives | matchsim.js → objcall.js | 7231 |
| Sim.ocWhy | objcall.js | 51 |
| Sim.offLaser | waves.js | 65004 |
| Sim.other | matchsim.js | 929175 |
| Sim.owned | matchsim.js | 30488 |
| Sim.pick | matchsim.js | 6 |
| Sim.pickKiller | matchsim.js | 0 |
| Sim.pickOff | matchsim.js | 1806 |
| Sim.plateCheck | waves.js | 768 |
| Sim.ppow | matchsim.js | 2978 |
| Sim.preObj | matchsim.js | 722 |
| Sim.prio | waves.js → engine2.js | 14735 |
| Sim.pushLane | matchsim.js | 679 |
| Sim.pushRate | waves.js | 18275 |
| Sim.rName | matchsim.js | 21 |
| Sim.reach | matchsim.js | 4786 |
| Sim.refresh | matchsim.js → spells.js | 74769 |
| Sim.reply | matchsim.js | 16 |
| Sim.retreat | matchsim.js | 1703 |
| Sim.rng | matchsim.js | 3 |
| Sim.safeTo | waves.js | 65004 |
| Sim.say | matchsim.js → commentary2.js | 551 |
| Sim.sayFight | matchsim.js → commentary2.js → commentary3.js | 91 |
| Sim.sayOpen | matchsim.js → commentary3.js | 21 |
| Sim.sayWhy | matchsim.js | 135 |
| Sim.shift | matchsim.js | 0 |
| Sim.shop | matchsim.js | 398 |
| Sim.shuffle | matchsim.js | 463 |
| Sim.siegeGo | waves.js → engine2.js | 38458 |
| Sim.siegeSpot | matchsim.js | 1054 |
| Sim.siegeTick | waves.js | 7234 |
| Sim.skirmish | matchsim.js → engine2.js | 722 |
| Sim.slots | matchsim.js | 455 |
| Sim.soul | matchsim.js | 81116 |
| Sim.standoff | matchsim.js | 68 |
| Sim.statTalk | commentary2.js | 37 |
| Sim.step | matchsim.js → kits.js → spells.js → engine2.js | 7234 |
| Sim.structOf | matchsim.js | 197859 |
| Sim.tanked | waves.js | 15554 |
| Sim.target | matchsim.js → engine2.js | 6569 |
| Sim.teleport | matchsim.js | 44 |
| Sim.threat | matchsim.js | 35375 |
| Sim.tone | commentary3.js | 74 |
| Sim.toward | matchsim.js | 5637 |
| Sim.towerGold | waves.js | 34 |
| Sim.towers | waves.js | 7234 |
| Sim.tpow | matchsim.js → engine2.js | 5754 |
| Sim.traitsIn | matchsim.js | 3 |
| Sim.twList | waves.js | 394050 |
| Sim.ultReady | matchsim.js → engine2.js | 36 |
| Sim.useUlt | matchsim.js → engine2.js → kit3.js | 2 |
| Sim.voice | matchsim.js | 529 |
| Sim.walk | matchsim.js | 71187 |
| Sim.wardOn | matchsim.js → vision.js | 53 |
| Sim.waves | waves.js | 7234 |
| Sim.wavesInit | waves.js | 3 |
| Sim.win | matchsim.js | 0 |
| Sim2.A | engine2.js | 241662 |
| Sim2.act | engine2.js | 0 |
| Sim2.addShield | engine2.js | 0 |
| Sim2.ambushPlan | engine2.js | 1445 |
| Sim2.ambushTick | engine2.js | 7231 |
| Sim2.attrs | engine2.js | 30 |
| Sim2.autoHit | engine2.js | 0 |
| Sim2.autoRaw | engine2.js | 21085 |
| Sim2.autoTarget | engine2.js | 0 |
| Sim2.avgDef | engine2.js | 19896 |
| Sim2.brain | engine2.js | 1445 |
| Sim2.buff | engine2.js | 39926 |
| Sim2.canSmite | engine2.js | 1736 |
| Sim2.cast | engine2.js | 0 |
| Sim2.cdReal | engine2.js | 313 |
| Sim2.cede | engine2.js | 639 |
| Sim2.cen | engine2.js | 64 |
| Sim2.chanTick | engine2.js | 0 |
| Sim2.choose | engine2.js | 0 |
| Sim2.contact | engine2.js | 7231 |
| Sim2.csGive | engine2.js | 32286 |
| Sim2.deal | engine2.js | 7440 |
| Sim2.defSpot | engine2.js | 204 |
| Sim2.diveOk | engine2.js | 412 |
| Sim2.dpsOf | engine2.js | 50038 |
| Sim2.ehp | engine2.js | 50038 |
| Sim2.encounter | engine2.js | 3615 |
| Sim2.exeOf | engine2.js | 7250 |
| Sim2.exhaust | engine2.js | 0 |
| Sim2.fightAt | engine2.js | 212 |
| Sim2.fightTick | engine2.js | 0 |
| Sim2.frac | engine2.js | 0 |
| Sim2.globalUlts | engine2.js | 7234 |
| Sim2.hitP | engine2.js | 0 |
| Sim2.ignite | engine2.js | 0 |
| Sim2.incoming | engine2.js | 11140 |
| Sim2.init | engine2.js | 3 |
| Sim2.isCarry | engine2.js | 5494 |
| Sim2.isoSafe | engine2.js | 7231 |
| Sim2.kit | engine2.js | 88 |
| Sim2.known | engine2.js | 35779 |
| Sim2.landTick | engine2.js | 7231 |
| Sim2.laneTick | engine2.js | 0 |
| Sim2.laneTickOld | engine2.js | 0 |
| Sim2.laning | engine2.js | 249 |
| Sim2.macro | engine2.js | 1445 |
| Sim2.mark3 | engine2.js | 18315 |
| Sim2.move | engine2.js | 458 |
| Sim2.moveToward | engine2.js | 297 |
| Sim2.mul | engine2.js | 23506 |
| Sim2.mz | engine2.js | 22344 |
| Sim2.objAward | engine2.js | 31 |
| Sim2.objFight | engine2.js | 7231 |
| Sim2.objHit | engine2.js | 899 |
| Sim2.objSoon | engine2.js | 5668 |
| Sim2.on | engine2.js | 3 |
| Sim2.pWin | engine2.js | 56 |
| Sim2.past | engine2.js | 9938 |
| Sim2.pay | engine2.js | 6885 |
| Sim2.pp | engine2.js | 7280 |
| Sim2.prioAdj | engine2.js | 14735 |
| Sim2.range | engine2.js | 27799 |
| Sim2.ready | engine2.js | 0 |
| Sim2.rest3 | engine2.js | 7234 |
| Sim2.retreat | engine2.js | 1172 |
| Sim2.see | engine2.js | 7231 |
| Sim2.seg | engine2.js | 16816 |
| Sim2.siegeGo | engine2.js | 38458 |
| Sim2.skirmish | engine2.js | 722 |
| Sim2.slay | engine2.js | 0 |
| Sim2.smiteDmg | engine2.js | 394 |
| Sim2.step3 | engine2.js | 18315 |
| Sim2.strength | engine2.js | 19896 |
| Sim2.structVal | engine2.js | 2521 |
| Sim2.summoners | engine2.js | 1172 |
| Sim2.sx | engine2.js | 13332 |
| Sim2.target | engine2.js | 6539 |
| Sim2.teamPP | engine2.js | 7280 |
| Sim2.tick | engine2.js | 7231 |
| Sim2.tick10 | engine2.js | 722 |
| Sim2.towerAt | engine2.js | 133 |
| Sim2.towerEscape | engine2.js | 7231 |
| Sim2.tpow | engine2.js | 5754 |
| Sim2.value | engine2.js | 0 |
| Sim2.waveDuty | engine2.js | 1445 |
| Sim2.waveFollow | engine2.js | 7231 |
| Sim2.waveOk | engine2.js | 11607 |
| Sim2.waveSpot | engine2.js | 9928 |
| Sim3.act | kit3.js | 18315 |
| Sim3.addShield | combat3.js | 301 |
| Sim3.autoHit | combat3.js | 13651 |
| Sim3.autoTarget | kit3.js → kits3/bcde.js | 14828 |
| Sim3.azirDir | combat3.js | 0 |
| Sim3.beta | combat3.js | 0 |
| Sim3.buffDrop | combat3.js | 116 |
| Sim3.buffGive | combat3.js | 12 |
| Sim3.buffOn | combat3.js | 102910 |
| Sim3.campInit | combat3.js | 3 |
| Sim3.campUp | combat3.js | 459 |
| Sim3.campWork | combat3.js | 87 |
| Sim3.cast | combat3.js → kit3.js | 2027 |
| Sim3.cdReal | combat3.js | 56355 |
| Sim3.choose | kit3.js | 16991 |
| Sim3.costOf | combat3.js | 110568 |
| Sim3.deal | combat3.js → kit3.js → kits3/wxyz.js | 7579 |
| Sim3.displace | combat3.js | 0 |
| Sim3.dot | combat3.js | 366 |
| Sim3.dotTick | combat3.js | 7231 |
| Sim3.exhaust | combat3.js | 0 |
| Sim3.fightTick | kit3.js | 7234 |
| Sim3.frac | combat3.js → kit3.js → kits3/fghij.js → kits3/mno.js | 23586 |
| Sim3.gankTick | combat3.js | 5356 |
| Sim3.heal | combat3.js | 5049 |
| Sim3.hitP | kit3.js | 10904 |
| Sim3.hook | combat3.js | 0 |
| Sim3.ignite | combat3.js | 2 |
| Sim3.init | combat3.js → kit3.js | 3 |
| Sim3.jgSpeed | combat3.js | 87 |
| Sim3.kit | combat3.js → kit3.js | 85719 |
| Sim3.laneTick | kit3.js | 7231 |
| Sim3.maxHP | combat3.js | 5129 |
| Sim3.mul | combat3.js | 23506 |
| Sim3.on | combat3.js | 3 |
| Sim3.oneHit | combat3.js → kit3.js | 3103 |
| Sim3.order | combat3.js | 303267 |
| Sim3.pWin | kit3.js | 7189 |
| Sim3.pay | combat3.js | 6885 |
| Sim3.pokePick | kit3.js | 11511 |
| Sim3.pre | combat3.js → kit3.js | 7234 |
| Sim3.pref | combat3.js | 0 |
| Sim3.rank | combat3.js | 347406 |
| Sim3.ready | combat3.js → kit3.js | 41056 |
| Sim3.regen | combat3.js | 6377 |
| Sim3.respawn | combat3.js | 116 |
| Sim3.setPref | combat3.js | 0 |
| Sim3.slay | kit3.js | 108 |
| Sim3.supT | combat3.js | 18880 |
| Sim3.tick | combat3.js | 7231 |
| Sim3.value | kit3.js | 2 |
| Skills.auto | skills.js | 4 |
| Skills.cast | skills.js | 0 |
| Skills.dodge | skills.js | 0 |
| Skills.hits | skills.js | 4223 |
| Skills.of | skills.js | 174 |
| Spells.blinkTo | spells.js | 313 |
| Spells.flash | spells.js | 84 |
| Spells.has | spells.js | 19468 |
| Spells.icon | spells.js | 125 |
| Spells.initUlt | spells.js | 0 |
| Spells.maxHP | spells.js | 36 |
| Spells.pick | spells.js | 30 |
| Spells.post | spells.js | 0 |
| Spells.pre | spells.js | 0 |
| Spells.reach | spells.js | 0 |
| Spells.ready | spells.js | 19468 |
| Spells.skill | spells.js | 0 |
| Spells.tick | spells.js | 7234 |
| Spells.ultName | spells.js | 0 |
| Spells.use | spells.js | 125 |
| Vision.bushAt | vision.js | 67993 |
| Vision.cover | vision.js | 480 |
| Vision.dataSpots | vision.js | 6164 |
| Vision.gain | vision.js | 13627 |
| Vision.glaive | vision.js | 24001 |
| Vision.inSight | vision.js | 73398 |
| Vision.kill | vision.js | 219 |
| Vision.lens | vision.js | 9873 |
| Vision.lit | vision.js | 177279 |
| Vision.mir | vision.js | 122343 |
| Vision.near | vision.js | 0 |
| Vision.other | vision.js | 219 |
| Vision.place | vision.js | 825 |
| Vision.seen | vision.js | 73398 |
| Vision.sources | vision.js | 480 |
| Vision.spots | vision.js | 6164 |
| Vision.tick | vision.js | 722 |
