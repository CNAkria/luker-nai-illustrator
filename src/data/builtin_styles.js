// Auto-extracted zero-Anlas built-in NAI V4.5 / V5 style preset catalog.
// Contains zero API keys, zero personal URLs, and zero paid reference assets.

export const STYLE_CATEGORIES = [
  {
    "id": "all",
    "label": "全部"
  },
  {
    "id": "erotic",
    "label": "Takaki 色气特化"
  },
  {
    "id": "illust",
    "label": "类脑清透立绘"
  },
  {
    "id": "cinema",
    "label": "正剧电影谱系"
  },
  {
    "id": "custom",
    "label": "自建 / 原图提取"
  }
];

export const BUILTIN_STYLES = [
  {
    "id": "takaki-v5-porcelain",
    "name": "Takaki · V5 瓷白微汗半写实",
    "category": "erotic",
    "badge": "盲测主力 V5",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "takaki-v45-gloss",
    "description": "256 图盲测主力 V5 配方：微距毛孔与汗珠光泽极强，双人复杂交叠与镜面空间零串色。",
    "prefixPrompt": "fur dataset, year_2025, year_2026, 8k, detailed, high_detail, huge_complexity, masterwork, masterpiece, best_quality, very_aesthetic, newest, highres, 1.5::delicate_facial_features, beautiful_face::, depth_of_field, 1.1::realistic_skin_texture::, 1.2::pores::, -0.5::flat_color, crudely_drawn_image::, 1.4::high_contrast::, soft_lighting, perfect_anatomy, 1.5::blender_(medium)::, 2::semi-realistic::, -2::cel_shading::, -5::3d_face, realistic_face::, -5::artist collaboration::, year 2025, best quality, absurdres, very detailed illustration, 0.52::artist:xipa::, 1.1::artist:sos_adult::, 0.72::artist:ie_(raarami)::, 0.7::artist:almondman, artist:himesaki_rinami::, 2::artist:senzyu::, 0.46::artist:hirune_(imomonono), artist:saintshiro::, 0.28::artist:manzal_sugar::, -0.8::flat_color::, 0.37::3d, blender_(medium)::, 1.27::realistic, photorealistic::, 0.8::glossy skin::, 1.1::photorealistic::, -2::wrong toes, multiple views::",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, @_@, mismatched pupils, glowing eyes, bad anatomy, lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, lowres, worst quality, low quality, bad quality, normal quality, jpeg artifacts, compression artifacts, blurry, out of focus, motion blur, depth of field, scan artifacts, unfinished, incomplete, upscaled, interpolated, text, logo, watermark, signature, username, bad anatomy, distorted anatomy, anatomical errors, bad proportions, bad limb, bad legs, bad feet, bad hands, mutated hands, extra fingers, missing fingers, fused fingers, extra limbs, missing limbs, amputee, mutation, deformed, disfigured, fused body, deformed face, asymmetrical face, deformed eyes, bad eyes, blank eyes, cloudy eyes, cross-eyed, lazy eye, uneven eyes, low detail eyes, unnatural pupils, unnatural hair, messy hair, oily skin, messy lines, sketch lines, rough lines, style mix, xinzoruo, milkpanda, artist collaboration, mixed styles, inconsistent style, conflicting styles, cropped, bad composition, distorted composition, bad perspective, multiple views, split screen, animation error, chromatic aberration, film grain, vertical banding, moire pattern, halftone, dithering, screentones, monochrome, greyscale, variant set, large variant set, character sheet, turnaround, reference sheet, comic, toon, oekaki, chibi, dated, 1990s (style), big anal, neck abnormality, long neck\", text, speech bubble, dialogue, watermark, signature, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, inset, border::",
    "params": {
      "steps": 28,
      "scale": 7.4,
      "cfgRescale": 0.76,
      "sampler": "k_dpmpp_sde",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "takaki-v45-gloss",
    "name": "Takaki · V4.5 浓墨光泽同人",
    "category": "erotic",
    "badge": "盲测主力 V4.5 · 0耗电",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "takaki-v45-gloss",
    "description": "256 图盲测主力 V4.5 配方（Oda non + Bunchi + Dino）：线条锐利、浓墨高反差日系成人同人志质感，0% 周常电量无限刷。",
    "prefixPrompt": "{{{artist:Oda non, artist:hiro_neisan, artist:hirune_(imomonono)}}}, 1.5::artist:bunchi::, 1.2::artist:hero_neisan::, 1.6::dino_(dinoartforame), fuzichoco::, 1.2::artist:sos_adult::, 0.5::artist:ndgd::, 1.2::artist:shiroi_yoru::, 1.2::artist:betabeet::, 0.7::artist:takeda_hiromatsu::, 1.5::artist:ie_(raarami)::, 1.1::artist:channel_(caststation)::, 1.2::artist:akagura::, 0.95::saintshiro::, 0.8::artist:mochirong::, 2.5::year 2025, illustration, official art, masterpiece, best quality, absurdres, very detailed illustration::",
    "suffixPrompt": "no text",
    "negativePrompt": "dairi, kanon (kurogane knights), rui (sugar3), 0.5::kou hiyoyo::, , -0.5::ningen mame::,, anatomical nonsense, bad anatomy, bad proportions, bad hands, bad feet, extra digits, missing finger, wrong hand, wrong feet，no toes, missing limbs, fused body parts, mismatched pupils, glowing eyes, deformed, bad perspective, sketch, lineart, 0.4::flat color::, bold lines, 2::multiple views, upscaled, watermark, copyright notice::, 1.5::simple background::, 1.3::floating particles::, chibi, speech bubble, text, ai-generated, lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, ugly, 4koma, chromatic aberration, dithering, halftone, screentone, logo, too many watermarks, negative space, blank page, blurry, glitch, signature, colorful, high contrast, overexposure, -1.2::simple face::, bad illustration, bad portrait, amateur, unfinished, fewer details, vertical lines, vertical banding, disorganized colors, mutation, distorted, disfigured, asymmetrical face, bad eyes, cloudy eyes, blank eyes, unnatural hair, pointy ears, bad limb, bad hand structure, extra hands, fewer digits, bad legs, extra legs, amputee, multiple girls, 3girls, 4girls, 5girls, 6+girls, extra characters, other people, background people, dated, old, doll, anthro, furry, toys, vibrant colors, shadows with figures, blush, distorted composition, turnaround, variant set, large variant set, reference, 2koma, text-only page, username, bad anatomy, bad proportions, deformed, lowres, blurry, worst quality, ugly, extra digits, watermark, text, bad hands, bad perspective, chibi, ai-generated, very displeasing, signature, negative space, bad illustration, mutation, distorted, bad eyes, extra hands, multiple girls, extra characters, dated, old, furry, blush, distorted composition, text, speech bubble, dialogue, watermark, signature, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, inset, border::",
    "params": {
      "steps": 28,
      "scale": 7.4,
      "cfgRescale": 0.76,
      "sampler": "k_dpmpp_sde",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "takaki-v5-plump2d",
    "name": "Takaki · V5 纯二次元饱满肉感",
    "category": "erotic",
    "badge": "原帖52图新串",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "takaki-v45-gloss",
    "description": "提取自原帖 098 号主力串（Ushikani + Kosubi + Shinjiro + Ukai Saki）：纯正日系饱满肉感色气风，弱化 3D 感，已剥除原帖气泡文字。",
    "prefixPrompt": "-5.1::artist collaboration::, year 2025, year 2026, masterpiece, best quality, absurdres, very detailed illustration, 1.4::artist:ushikani kassen::, 1.21::artist:kosubi_(tsuneta328)::, 0.87::artist:hero_neisan::, 0.8::glossy skin::, 1.2::artist:hotate-chan::, 1.2::artist:shinjiro::, 0.6::artist:chamchami::, 0.58::artist:bunchi::, 0.45::artist:Oda_non::, 0.6::artist:sos_adult::, 1.5::artist:ukai saki::, 1.2::artist:mx2j::, -0.8::flat_color::, 0.5::3d, blender_(medium)::, 0.9::realistic::, no_lineart",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, text, speech bubble, dialogue, watermark, signature, username, artist name, bad anatomy, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, unfinished, split screen, comic panels, 4koma, frame, border",
    "params": {
      "steps": 28,
      "scale": 6.5,
      "cfgRescale": 0.0,
      "sampler": "k_dpmpp_sde",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "takaki-v5-painterly",
    "name": "Takaki · V5 暗夜厚涂笔触色气",
    "category": "erotic",
    "badge": "厚涂去线稿",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "takaki-v45-hirune",
    "description": "提取自原帖 087 号串（Oda_non + Hero_neisan + Ie）：强绘画笔触与深色氛围厚涂，无生硬黑线框。",
    "prefixPrompt": "2.2::painterly brush strokes, digital illustration, official art, perfect anatomy::, 1.8::beautiful eyes, rich deep colors::, -5.1::artist collaboration, sharp thin outline::, -2::flat_color, rough sketch, pixelation, lineart::, {{{artist:Oda_non, artist:hirune_(imomonono)}}}, 1.49::artist:hero_neisan::, 0.6::artist:bunchi::, 0.73::artist:ie_(raarami)::, 0.43::artist:betabeet::, 0.82::artist:sos_adult::, 0.3::dino_(dinoartforame), fuzichoco::, 0.2::artist:akagura::, 0.15::artist:ndgd::, 0.13::artist:shiroi_yoru::",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, text, speech bubble, dialogue, watermark, signature, username, artist name, bad anatomy, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, unfinished, split screen, comic panels, 4koma, frame, border",
    "params": {
      "steps": 28,
      "scale": 5.9,
      "cfgRescale": 0.44,
      "sampler": "k_dpmpp_sde",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "takaki-v45-oily3d",
    "name": "Takaki · V4.5 油亮高光立体肉感",
    "category": "erotic",
    "badge": "V4.5 · 0耗电",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "takaki-v45-oily3d",
    "description": "提取自原帖 028 号串（Motsuaki + Gsusart + Nixeu + Ruanjia + WLOP）：次表面散射油亮水光肌理，立体体积感强。",
    "prefixPrompt": "fur dataset, 1.8::oily shiny skin, subsurface scattering, smooth shading::, 0.7::no lineart::, 2.2::intricate detailed, best quality, absurdres::, 1.2::year 2025::, -4::artist collaboration::, -3::simple illustration, flat anime coloring::, 1.3::artist:nixeu, artist:ruanjia::, 1.8::artist:motsuaki, artist:gsusart, artist:hika, artist:bunchi, artist:ie_(raarami)::, 1.1::artist:dikko, artist:wlop, artist:cle_masahiro, artist:null_(nyanpyoun), artist:kanzarin, artist:mochirong, artist:quasarcake, artist:yd_(orange_maru), artist:xiujia_yihuizi::",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "dairi, kanon (kurogane knights), rui (sugar3), 0.5::kou hiyoyo::, , -0.5::ningen mame::,, anatomical nonsense, bad anatomy, bad proportions, bad hands, bad feet, extra digits, missing finger, wrong hand, wrong feet，no toes, missing limbs, fused body parts, mismatched pupils, glowing eyes, deformed, bad perspective, sketch, lineart, 0.4::flat color::, bold lines, 2::multiple views, upscaled, watermark, copyright notice::, 1.5::simple background::, 1.3::floating particles::, chibi, speech bubble, text, ai-generated, lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, ugly, 4koma, chromatic aberration, dithering, halftone, screentone, logo, too many watermarks, negative space, blank page, blurry, glitch, signature, colorful, high contrast, overexposure, -1.2::simple face::, bad illustration, bad portrait, amateur, unfinished, fewer details, vertical lines, vertical banding, disorganized colors, mutation, distorted, disfigured, asymmetrical face, bad eyes, cloudy eyes, blank eyes, unnatural hair, pointy ears, bad limb, bad hand structure, extra hands, fewer digits, bad legs, extra legs, amputee, multiple girls, 3girls, 4girls, 5girls, 6+girls, extra characters, other people, background people, dated, old, doll, anthro, furry, toys, vibrant colors, shadows with figures, blush, distorted composition, turnaround, variant set, large variant set, reference, 2koma, text-only page, username, bad anatomy, bad proportions, deformed, lowres, blurry, worst quality, ugly, extra digits, watermark, text, bad hands, bad perspective, chibi, ai-generated, very displeasing, signature, negative space, bad illustration, mutation, distorted, bad eyes, extra hands, multiple girls, extra characters, dated, old, furry, blush, distorted composition, text, speech bubble, watermark, signature, multiple views, comic, panels",
    "params": {
      "steps": 28,
      "scale": 6.9,
      "cfgRescale": 0.72,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "takaki-v45-hirune",
    "name": "Takaki · V4.5 柔美修长熟女风",
    "category": "erotic",
    "badge": "V4.5 · 0耗电",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "takaki-v45-hirune",
    "description": "提取自原帖 051 号串（Hirune + Honjou Raita + Chamchami）：九头身修长比例、精致发丝与电影级轮廓光，极契合御姐与母系角色。",
    "prefixPrompt": "{{{{artist:hirune_(imomonono)}}}}, 1.3::artist:honjou_raita, artist:nakamura_regura, artist:chamchami::, 1.5::highly detailed face, beautiful hair strands, refined expressive eyes::, 1.35::rim lighting, deep shadows, volumetric lighting, high contrast, cinematic lighting::, 1.2::dramatic highlights, sharp focus::, 2.2::best quality, absurdres, very aesthetic, detailed, masterpiece, official art::",
    "suffixPrompt": "no text",
    "negativePrompt": "dairi, kanon (kurogane knights), rui (sugar3), 0.5::kou hiyoyo::, , -0.5::ningen mame::,, anatomical nonsense, bad anatomy, bad proportions, bad hands, bad feet, extra digits, missing finger, wrong hand, wrong feet，no toes, missing limbs, fused body parts, mismatched pupils, glowing eyes, deformed, bad perspective, sketch, lineart, 0.4::flat color::, bold lines, 2::multiple views, upscaled, watermark, copyright notice::, 1.5::simple background::, 1.3::floating particles::, chibi, speech bubble, text, ai-generated, lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, ugly, 4koma, chromatic aberration, dithering, halftone, screentone, logo, too many watermarks, negative space, blank page, blurry, glitch, signature, colorful, high contrast, overexposure, -1.2::simple face::, bad illustration, bad portrait, amateur, unfinished, fewer details, vertical lines, vertical banding, disorganized colors, mutation, distorted, disfigured, asymmetrical face, bad eyes, cloudy eyes, blank eyes, unnatural hair, pointy ears, bad limb, bad hand structure, extra hands, fewer digits, bad legs, extra legs, amputee, multiple girls, 3girls, 4girls, 5girls, 6+girls, extra characters, other people, background people, dated, old, doll, anthro, furry, toys, vibrant colors, shadows with figures, blush, distorted composition, turnaround, variant set, large variant set, reference, 2koma, text-only page, username, bad anatomy, bad proportions, deformed, lowres, blurry, worst quality, ugly, extra digits, watermark, text, bad hands, bad perspective, chibi, ai-generated, very displeasing, signature, negative space, bad illustration, mutation, distorted, bad eyes, extra hands, multiple girls, extra characters, dated, old, furry, blush, distorted composition, text, speech bubble, watermark, signature, multiple views, comic, panels",
    "params": {
      "steps": 28,
      "scale": 6.8,
      "cfgRescale": 0.68,
      "sampler": "k_dpmpp_sde",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "iflove-v5-ask-freng",
    "name": "智库精选 · V5 清透丝滑插画 (Ask × Entei)",
    "category": "illust",
    "badge": "清透百搭",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "giver-v45-25d",
    "description": "提取自智库精选 01 号串（Entei Ryu + Ask + Gomzi + Tekito Midori）：色彩干净通透，男女角色骨相均极俊美自然。",
    "prefixPrompt": "1.01::artist:feipin zhanshi::, 1.44::artist:entei_ryu::, 0.87::artist:ask (askzy)::, 1.48::artist:gomzi::, 0.81::artist:quuni::, 1.28::artist:matcha (mattyan)::, 1.91::artist:tekito_midori::",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, text, speech bubble, dialogue, watermark, signature, username, artist name, bad anatomy, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, unfinished, split screen, comic panels, 4koma, frame, border",
    "params": {
      "steps": 28,
      "scale": 5.0,
      "cfgRescale": 0.18,
      "sampler": "k_dpmpp_2m_sde",
      "scheduler": "native",
      "variety": false
    }
  },
  {
    "id": "iflove-v5-rella-reagan",
    "name": "智库精选 · V5 戏剧光影立绘 (Rella × Reagan)",
    "category": "illust",
    "badge": "氛围光影",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "giver-v45-25d",
    "description": "提取自智库精选 06 号串（Reagan Long + Barbarian TK + Rella + Sui Yamami）：戏剧性冷暖打光与精致立绘质感。",
    "prefixPrompt": "1.77::artist:reagan_long::, 1.86::artist:barbarian tk::, 1.56::artist:rella::, 1.16::artist:sui_yamami::, 1.24::artist:Zero_Q_0q::",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, text, speech bubble, dialogue, watermark, signature, username, artist name, bad anatomy, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, unfinished, split screen, comic panels, 4koma, frame, border",
    "params": {
      "steps": 28,
      "scale": 5.0,
      "cfgRescale": 0.18,
      "sampler": "k_dpmpp_2m_sde",
      "scheduler": "native",
      "variety": false
    }
  },
  {
    "id": "iflove-v5-gogalking",
    "name": "智库精选 · V5 鲜明张力现代风 (Gogalking × Haze)",
    "category": "illust",
    "badge": "现代都市",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "takaki-v45-gloss",
    "description": "提取自智库精选 03 号串（Gogalking + Haze + Taotao）：线条张力强，极适合现代都市、街头与恶女/辣妹题材。",
    "prefixPrompt": "1.21::artist:gogalking::, 0.8::artist:nyte_tyde::, 1.38::artist:haze_(7h4ze)::, 1.2::artist:feipin zhanshi::, 1.84::artist:taotao::",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, text, speech bubble, dialogue, watermark, signature, username, artist name, bad anatomy, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, unfinished, split screen, comic panels, 4koma, frame, border",
    "params": {
      "steps": 28,
      "scale": 5.0,
      "cfgRescale": 0.18,
      "sampler": "k_dpmpp_2m_sde",
      "scheduler": "native",
      "variety": false
    }
  },
  {
    "id": "iflove-v5-krenz",
    "name": "智库精选 · V5 扎实结构厚涂 (Krenz × Dayama)",
    "category": "illust",
    "badge": "结构厚涂",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "giver-v45-25d",
    "description": "提取自智库精选 05 号串（Krenz + Dayama + Ruoganzhao + Freng）：人体透视结构硬朗扎实，大角度镜头不易崩。",
    "prefixPrompt": "1.47::artist:krenz::, 1.27::artist:dayama::, 1.63::artist:ruoganzhao::, 1.35::artist:barbarian tk::, 0.86::artist:freng::",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, text, speech bubble, dialogue, watermark, signature, username, artist name, bad anatomy, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, unfinished, split screen, comic panels, 4koma, frame, border",
    "params": {
      "steps": 28,
      "scale": 5.0,
      "cfgRescale": 0.18,
      "sampler": "k_dpmpp_2m_sde",
      "scheduler": "native",
      "variety": false
    }
  },
  {
    "id": "giver-v45-25d",
    "name": "Giver · V4.5 柔雾低饱和 2.5D 写实",
    "category": "illust",
    "badge": "V4.5 · 0耗电",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "giver-v45-25d",
    "description": "提取自 Giver 画风研究串（BM94199 + Ruanjia + Nixeu + Rella）：高级柔雾低饱和微写实妆容风，0% 周常耗电。",
    "prefixPrompt": "1.2::exquisite makeup, stunning face, official art style::, 3.2::3d, realistic, photorealistic::, 0.65::oda_non::, 1.75::bm94199::, 1.35::ruanjia::, 1.05::wo_jiushi_kanbudong::, 1.05::artist:seven_(sixplusone)::, 0.8::nixeu::, 0.93::artist:rella::, desaturated, muted colors, soft lighting",
    "suffixPrompt": "location, very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, text, speech bubble, dialogue, watermark, signature, username, artist name, bad anatomy, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, unfinished, split screen, comic panels, 4koma, frame, border",
    "params": {
      "steps": 28,
      "scale": 6.0,
      "cfgRescale": 0.85,
      "sampler": "k_dpmpp_2m",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "sf-z04-ciloranko",
    "name": "正剧谱系 · Ciloranko 华丽水润光泽",
    "category": "cinema",
    "badge": "SF-Z04",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "giver-v45-25d",
    "description": "工作台 SF-Z04 零垫图纯画师配方（Ciloranko + Wanke + Modare）：肤质与唇部水润高光饱满，浪漫奇幻正剧首选。",
    "prefixPrompt": "1.1::artist:ciloranko::, 0.8::artist:wanke::, 0.5::artist:modare::, luminous glossy highlights, rich jewel-toned color depth, delicate hair strands, painterly fantasy illustration",
    "suffixPrompt": "best quality, amazing quality, very aesthetic, masterpiece, absurdres, no text",
    "negativePrompt": "lowres, worst quality, bad quality, bad anatomy, bad hands, extra digits, fewer digits, blurry, out of focus, blank glowing eyes, no pupils, chibi, speech bubble, text, watermark, signature, username, ui, frame, border, multiple views, character sheet, turnaround, comic panels, split screen",
    "params": {
      "steps": 23,
      "scale": 5.3,
      "cfgRescale": 0.2,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": true
    }
  },
  {
    "id": "sf-z03-yoneyama",
    "name": "正剧谱系 · 米山舞流光动态原画",
    "category": "cinema",
    "badge": "SF-Z03",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "takaki-v45-gloss",
    "description": "工作台 SF-Z03 配方（Yoneyama Mai + Tarou2 + Redjuice）：高速流光粒子、飞散碎发与大透视战斗/高潮定格。",
    "prefixPrompt": "1.15::artist:yoneyama mai::, 0.55::artist:tarou2::, 0.4::artist:redjuice::, kinetic motion blur, chromatic aberration accents, luminous prism light streaks, dynamic foreshortening, stylish modern anime key visual",
    "suffixPrompt": "best quality, amazing quality, very aesthetic, masterpiece, absurdres, no text",
    "negativePrompt": "lowres, worst quality, bad quality, bad anatomy, bad hands, extra digits, fewer digits, blurry, out of focus, blank glowing eyes, no pupils, chibi, speech bubble, text, watermark, signature, username, ui, frame, border, multiple views, character sheet, turnaround, comic panels, split screen",
    "params": {
      "steps": 23,
      "scale": 5.2,
      "cfgRescale": 0.2,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": true
    }
  },
  {
    "id": "sf-z12-guweiz",
    "name": "正剧谱系 · Guweiz 清冷电影宽银幕",
    "category": "cinema",
    "badge": "SF-Z12",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "giver-v45-25d",
    "description": "工作台 SF-Z12 配方（Guweiz + Kan Liu + Zheng Wei Gu）：冷雨青灰与暖灯倒影交织的叙事电影感。",
    "prefixPrompt": "1.15::artist:guweiz::, 0.5::artist:kan liu (666k)::, 0.35::artist:zheng wei gu::, cinematic framing, cool slate atmosphere and warm light reflections, moody atmospheric mist",
    "suffixPrompt": "best quality, amazing quality, very aesthetic, masterpiece, absurdres, no text",
    "negativePrompt": "lowres, worst quality, bad quality, bad anatomy, bad hands, extra digits, fewer digits, blurry, out of focus, blank glowing eyes, no pupils, chibi, speech bubble, text, watermark, signature, username, ui, frame, border, multiple views, character sheet, turnaround, comic panels, split screen",
    "params": {
      "steps": 23,
      "scale": 5.2,
      "cfgRescale": 0.2,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": true
    }
  },
  {
    "id": "sf-z18-vn-noir",
    "name": "正剧谱系 · 黑金高反差视觉小说",
    "category": "cinema",
    "badge": "SF-Z18",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "takaki-v45-gloss",
    "description": "工作台 SF-Z18 配方（Koyorin + Morikura En + Jhony Caballero）：大片纯黑明暗剪影撞击高饱和冷艳高光。",
    "prefixPrompt": "0.85::artist:koyorin::, 0.7::artist:morikura en::, 0.6::artist:jhony caballero::, stark noir chiaroscuro ink shadows, graphic novel cover composition, dramatic silhouette",
    "suffixPrompt": "best quality, amazing quality, very aesthetic, masterpiece, absurdres, no text",
    "negativePrompt": "lowres, worst quality, bad quality, bad anatomy, bad hands, extra digits, fewer digits, blurry, out of focus, blank glowing eyes, no pupils, chibi, speech bubble, text, watermark, signature, username, ui, frame, border, multiple views, character sheet, turnaround, comic panels, split screen",
    "params": {
      "steps": 23,
      "scale": 5.4,
      "cfgRescale": 0.2,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": true
    }
  },
  {
    "id": "sf-z17-retro-ova",
    "name": "正剧谱系 · 90年代复古赛璐璐 OVA",
    "category": "cinema",
    "badge": "SF-Z17",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "takaki-v45-hirune",
    "description": "工作台 SF-Z17 配方（川尻善昭 + 美树本晴彦 + 漆原智志）：90 年代硬派 OVA 复古赛璐璐高光阴影与胶片光晕。",
    "prefixPrompt": "0.9::artist:kawajiri yoshiaki::, 0.7::artist:mikimoto haruhiko::, 0.6::artist:urushihara satoshi::, 1990s anime ova cel shading, hand-painted gouache background, retro film halation glow, deep shadow contrast",
    "suffixPrompt": "best quality, amazing quality, very aesthetic, masterpiece, absurdres, no text",
    "negativePrompt": "lowres, worst quality, bad quality, bad anatomy, bad hands, extra digits, fewer digits, blurry, out of focus, blank glowing eyes, no pupils, chibi, speech bubble, text, watermark, signature, username, ui, frame, border, multiple views, character sheet, turnaround, comic panels, split screen",
    "params": {
      "steps": 23,
      "scale": 5.5,
      "cfgRescale": 0.2,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": true
    }
  }
];

export function findStyleById(styleId, customStyles = []) {
  const all = [...(Array.isArray(customStyles) ? customStyles : []), ...BUILTIN_STYLES];
  return all.find((item) => item && item.id === styleId) || BUILTIN_STYLES[0];
}
