// The music assignment comes from the catalogue, independently of the editable design.
export const ENGAGEMENT_DEFINITION = {
  "id": "film-engagement-v1",
  "design": "engagement-v1",
  "name": "Meera & Arjun Engagement",
  "collection": "INVITATION VIDEOS",
  "description": "A Tamil engagement invitation in six scenes.",
  "filename": "engagement.mp4",
  "form": {
    "version": 1,
    "title": "Personalise your engagement invitation",
    "steps": [
      {
        "id": "bride",
        "title": "Bride",
        "scene": "bride",
        "questions": [
          {
            "path": "bride",
            "label": "Bride name",
            "type": "text",
            "maxLength": 45,
            "required": true
          }
        ]
      },
      {
        "id": "groom",
        "title": "Groom",
        "scene": "groom",
        "questions": [
          {
            "path": "groom",
            "label": "Groom name",
            "type": "text",
            "maxLength": 45,
            "required": true
          }
        ]
      },
      {
        "id": "ceremony",
        "title": "Ceremony",
        "scene": "ceremony",
        "questions": [
          {
            "path": "date",
            "label": "Ceremony date",
            "type": "date",
            "maxLength": 10,
            "required": true
          },
          {
            "path": "time",
            "label": "Time as displayed",
            "type": "text",
            "maxLength": 38,
            "required": true
          }
        ]
      },
      {
        "id": "venue",
        "title": "Venue",
        "scene": "venue",
        "questions": [
          {
            "path": "venue",
            "label": "Venue name",
            "type": "text",
            "maxLength": 84,
            "required": true
          },
          {
            "path": "city",
            "label": "Area and city",
            "type": "text",
            "maxLength": 55,
            "required": true
          }
        ]
      },
      {
        "id": "characters",
        "title": "Photos",
        "offerOnNext": true,
        "scene": "bride",
        "questions": []
      },
      {
        "id": "music",
        "title": "Music",
        "questions": []
      },
      {
        "id": "review",
        "title": "Review",
        "scene": "closing",
        "questions": []
      }
    ]
  },
  "defaults": {
    "bride": "",
    "groom": "",
    "date": "",
    "time": "",
    "venue": "",
    "city": "",
    "music": {
      "mode": "none"
    },
    "photos": {}
  },
  "example": {
    "bride": "Meera",
    "groom": "Arjun",
    "date": "2027-01-20",
    "time": "9:00 – 10:00 AM",
    "venue": "The Leela Palace",
    "city": "MRC Nagar, Chennai",
    "music": {
      "mode": "none"
    },
    "photos": {}
  },
  "photoFees": {
    "oneclick": 39900
  },
  "sceneGenerationModel": "google/nano-banana-3",
  "artDirection": "Match the warm, softly sculpted 3D Tamil engagement figures in this particular illustration. Rebuild each face in that medium with the person’s own features, hairline, age, complexion and undertone. Keep skin colour consistent from face to hands. Light the face with a soft golden key, warm rim light and lifted shadows for a luminous glow. Keep the silk weave and intricate gold embroidery crisp.",
  "identityPrompts": {
    "bride": "Study the bride in this photograph for the Tamil engagement film. Return two equally sized head-and-shoulder views of this one woman, straight on and at a slight angle, side by side on one transparent PNG. Keep her real face shape, eye spacing, brows, nose, hairline, skin tone and age. Preserve the tiny red bindi exactly as photographed. Give her a gentle closed-lip smile with no teeth. Use natural light, a plain neutral top and no text, hands or background.",
    "groom": "Study the groom in this photograph for the Tamil engagement film. Show only this man in two clear head-and-shoulder portraits of equal size, one facing forward and one at a gentle three-quarter angle. Preserve his face shape, brows, eyes, nose, hairline, hair texture, beard and moustache as photographed. Keep his complexion and age. Close his lips in a relaxed smile with no teeth. Return one transparent PNG with natural light, a neutral top, no text and no scenery."
  },
  "photoSlots": [
    {
      "slot": "bride",
      "label": "Seated bride",
      "scene": "bride",
      "people": [
        "bride"
      ],
      "wardrobe": "Bride in a rose-pink Kanchipuram silk saree with woven gold lotus borders and a deep magenta embroidered blouse. Preserve her gold necklace, jhumkas, bangles, hair ornament, jasmine and henna. Add luminous bridal makeup with softly defined kohl eyes, delicate gold shimmer on the lids, rose blush, a subtle cheekbone highlight and satin rose lips.",
      "direction": "Show only the seated bride. Keep her head tilted toward screen right, chin lifted and eyes looking up to screen right. Keep the long braid over her right shoulder on screen left. Her henna-covered hands rest together over the folded skirt. Keep the full fan of pleats across the bottom edge.",
      "faceDetail": [
        0.25,
        0,
        0.36,
        0.34
      ],
      "authoredLayer": {
        "file": "stars.png",
        "rect": [
          0,
          0,
          923,
          887
        ]
      },
      "alignment": "reference",
      "mode": "cutout",
      "prompts": {
        "oneclick": "Repaint the seated bride from Picture 1. Picture 2 shows two views of the same bride. Translate her features into the softly rounded, expressive face of the seated figure.\n\nMatch the warm, softly sculpted 3D Tamil engagement figures in this particular illustration. Rebuild each face in that medium with the person’s own features, hairline, age, complexion and undertone. Keep skin colour consistent from face to hands. Light the face with a soft golden key, warm rim light and lifted shadows for a luminous glow. Keep the silk weave and intricate gold embroidery crisp.\n\nBride in a rose-pink Kanchipuram silk saree with woven gold lotus borders and a deep magenta embroidered blouse. Preserve her gold necklace, jhumkas, bangles, hair ornament, jasmine and henna. Add luminous bridal makeup with softly defined kohl eyes, delicate gold shimmer on the lids, rose blush, a subtle cheekbone highlight and satin rose lips.\n\nShow only the seated bride. Keep her head tilted toward screen right, chin lifted and eyes looking up to screen right. Keep the long braid over her right shoulder on screen left. Her henna-covered hands rest together over the folded skirt. Keep the full fan of pleats across the bottom edge.\n\nKeep the bride’s tiny round deep-red kumkum bindi in the same position and proportion as her reference photo, centered just above the brows. Match its diameter relative to her face, about 2.5 percent of her face width. Keep it flat, plain and separate from the gold hair ornament. The groom has no forehead mark.\n\nLet a pin of light catch each upturned eye. Keep her chin poised naturally above the necklace. Follow the sample’s wide, nearly square silhouette from crown to pleated hem. Preserve every pleat at the lower edge.\n\nKeep each smile soft with both lips touching. No teeth, even if the sample shows them. Keep the exact pose, proportions, framing and placement of the style illustration. Return only the illustrated figure or pair on a transparent PNG of the same aspect ratio. No scene background, words, framing, contact sheet or additional figures.",
        "diy": "Repaint the seated bride in the Style sample. Use the Bride likeness panel, or the second attachment if supplied separately, for her facial identity.\n\nMatch the warm, softly sculpted 3D Tamil engagement figures in this particular illustration. Rebuild each face in that medium with the person’s own features, hairline, age, complexion and undertone. Keep skin colour consistent from face to hands. Light the face with a soft golden key, warm rim light and lifted shadows for a luminous glow. Keep the silk weave and intricate gold embroidery crisp.\n\nBride in a rose-pink Kanchipuram silk saree with woven gold lotus borders and a deep magenta embroidered blouse. Preserve her gold necklace, jhumkas, bangles, hair ornament, jasmine and henna. Add luminous bridal makeup with softly defined kohl eyes, delicate gold shimmer on the lids, rose blush, a subtle cheekbone highlight and satin rose lips.\n\nShow only the seated bride. Keep her head tilted toward screen right, chin lifted and eyes looking up to screen right. Keep the long braid over her right shoulder on screen left. Her henna-covered hands rest together over the folded skirt. Keep the full fan of pleats across the bottom edge.\n\nKeep the bride’s tiny round deep-red kumkum bindi in the same position and proportion as her reference photo, centered just above the brows. Match its diameter relative to her face, about 2.5 percent of her face width. Keep it flat, plain and separate from the gold hair ornament. The groom has no forehead mark.\n\nLet a pin of light catch each upturned eye. Keep her chin poised naturally above the necklace. Follow the sample’s wide, nearly square silhouette from crown to pleated hem. Preserve every pleat at the lower edge.\n\nKeep each smile soft with both lips touching. No teeth, even if the sample shows them. Keep the exact pose, proportions, framing and placement of the style illustration. Return only the illustrated figure or pair on a transparent PNG of the same aspect ratio. No scene background, words, framing, contact sheet or additional figures."
      },
      "reference": "/assets/video-scenes/engagement-v1/assets/ref-bride.webp"
    },
    {
      "slot": "groom",
      "label": "Seated groom",
      "scene": "groom",
      "people": [
        "groom"
      ],
      "wardrobe": "Groom in an ivory brocade sherwani with a stand collar and gold buttons, ivory trousers and a peach-gold silk angavastram over his left shoulder. Give the groom a polished wedding look with well-groomed hair and beard, a subtle even satin finish and warm, natural highlights on his cheeks. Retain the wristwatch and gold-embroidered shoes.",
      "direction": "Show only the groom seated cross-legged, fingers loosely interlaced at the centre of his lap. Keep his chin angled toward screen left and eyes looking up to screen left, his cheek raised in a closed-lip smile. Keep both knees, shoes and the draped shawl inside the frame.",
      "faceDetail": [
        0.3,
        0,
        0.4,
        0.34
      ],
      "authoredLayer": {
        "file": "stars.png",
        "rect": [
          924,
          0,
          850,
          887
        ]
      },
      "alignment": "reference",
      "mode": "cutout",
      "prompts": {
        "oneclick": "Redraw the seated groom in Picture 1 with the identity of the man in Picture 2. Both views show the same man. Keep his own hairline, brows, beard shape and moustache.\n\nMatch the warm, softly sculpted 3D Tamil engagement figures in this particular illustration. Rebuild each face in that medium with the person’s own features, hairline, age, complexion and undertone. Keep skin colour consistent from face to hands. Light the face with a soft golden key, warm rim light and lifted shadows for a luminous glow. Keep the silk weave and intricate gold embroidery crisp.\n\nGroom in an ivory brocade sherwani with a stand collar and gold buttons, ivory trousers and a peach-gold silk angavastram over his left shoulder. Give the groom a polished wedding look with well-groomed hair and beard, a subtle even satin finish and warm, natural highlights on his cheeks. Retain the wristwatch and gold-embroidered shoes.\n\nShow only the groom seated cross-legged, fingers loosely interlaced at the centre of his lap. Keep his chin angled toward screen left and eyes looking up to screen left, his cheek raised in a closed-lip smile. Keep both knees, shoes and the draped shawl inside the frame.\n\nKeep the warm edge of light along his cheek and the ivory sleeve. Brighten his eyes and give his cheeks a healthy, groomed sheen. Keep the head tilt, the space above the collar and the entire cross-legged silhouette from the sample.\n\nKeep each smile soft with both lips touching. No teeth, even if the sample shows them. Keep the exact pose, proportions, framing and placement of the style illustration. Return only the illustrated figure or pair on a transparent PNG of the same aspect ratio. No scene background, words, framing, contact sheet or additional figures.",
        "diy": "Edit the seated groom in the Style sample using the Groom likeness portrait, or the second attachment if separate. Keep his own hairline, brows, beard and moustache.\n\nMatch the warm, softly sculpted 3D Tamil engagement figures in this particular illustration. Rebuild each face in that medium with the person’s own features, hairline, age, complexion and undertone. Keep skin colour consistent from face to hands. Light the face with a soft golden key, warm rim light and lifted shadows for a luminous glow. Keep the silk weave and intricate gold embroidery crisp.\n\nGroom in an ivory brocade sherwani with a stand collar and gold buttons, ivory trousers and a peach-gold silk angavastram over his left shoulder. Give the groom a polished wedding look with well-groomed hair and beard, a subtle even satin finish and warm, natural highlights on his cheeks. Retain the wristwatch and gold-embroidered shoes.\n\nShow only the groom seated cross-legged, fingers loosely interlaced at the centre of his lap. Keep his chin angled toward screen left and eyes looking up to screen left, his cheek raised in a closed-lip smile. Keep both knees, shoes and the draped shawl inside the frame.\n\nKeep the warm edge of light along his cheek and the ivory sleeve. Brighten his eyes and give his cheeks a healthy, groomed sheen. Keep the head tilt, the space above the collar and the entire cross-legged silhouette from the sample.\n\nKeep each smile soft with both lips touching. No teeth, even if the sample shows them. Keep the exact pose, proportions, framing and placement of the style illustration. Return only the illustrated figure or pair on a transparent PNG of the same aspect ratio. No scene background, words, framing, contact sheet or additional figures."
      },
      "reference": "/assets/video-scenes/engagement-v1/assets/ref-groom.webp"
    },
    {
      "slot": "couple",
      "label": "Ring exchange",
      "scene": "venue",
      "people": [
        "bride",
        "groom"
      ],
      "wardrobe": "Bride in a rose-pink Kanchipuram silk saree with woven gold lotus borders and a deep magenta embroidered blouse. Preserve her gold necklace, jhumkas, bangles, hair ornament, jasmine and henna. Add luminous bridal makeup with softly defined kohl eyes, delicate gold shimmer on the lids, rose blush, a subtle cheekbone highlight and satin rose lips. Groom in an ivory brocade sherwani with a stand collar and gold buttons, ivory trousers and a peach-gold silk angavastram over his left shoulder. Give the groom a polished wedding look with well-groomed hair and beard, a subtle even satin finish and warm, natural highlights on his cheeks.",
      "direction": "Full-length couple, taller groom on screen left leaning down to screen right, bride on screen right looking up to screen left. Their eyes meet. Keep his hands placing the ring on her extended hand, their fingers touching below chest height. Preserve her complete saree hem and both pairs of feet.",
      "faceDetail": [
        0.18,
        0,
        0.62,
        0.27
      ],
      "authoredLayer": {
        "file": "couple.png",
        "rect": [
          0,
          0,
          1024,
          1536
        ]
      },
      "alignment": "reference",
      "mode": "cutout",
      "prompts": {
        "oneclick": "Repaint the full-length ring exchange from Picture 1. The woman in Picture 2 is the bride on the RIGHT. The man in Picture 3 is the groom on the LEFT. The two views per portrait show one person each.\n\nMatch the warm, softly sculpted 3D Tamil engagement figures in this particular illustration. Rebuild each face in that medium with the person’s own features, hairline, age, complexion and undertone. Keep skin colour consistent from face to hands. Light the face with a soft golden key, warm rim light and lifted shadows for a luminous glow. Keep the silk weave and intricate gold embroidery crisp.\n\nBride in a rose-pink Kanchipuram silk saree with woven gold lotus borders and a deep magenta embroidered blouse. Preserve her gold necklace, jhumkas, bangles, hair ornament, jasmine and henna. Add luminous bridal makeup with softly defined kohl eyes, delicate gold shimmer on the lids, rose blush, a subtle cheekbone highlight and satin rose lips. Groom in an ivory brocade sherwani with a stand collar and gold buttons, ivory trousers and a peach-gold silk angavastram over his left shoulder. Give the groom a polished wedding look with well-groomed hair and beard, a subtle even satin finish and warm, natural highlights on his cheeks.\n\nFull-length couple, taller groom on screen left leaning down to screen right, bride on screen right looking up to screen left. Their eyes meet. Keep his hands placing the ring on her extended hand, their fingers touching below chest height. Preserve her complete saree hem and both pairs of feet.\n\nKeep the bride’s tiny round deep-red kumkum bindi in the same position and proportion as her reference photo, centered just above the brows. Match its diameter relative to her face, about 2.5 percent of her face width. Keep it flat, plain and separate from the gold hair ornament. The groom has no forehead mark.\n\nKeep the golden light tracing the groom’s left sleeve and the pleats by the bride’s feet. Make the gaze between them tender. Preserve the small ring and the two hands meeting at the centre. Show the bride’s red dot at the correct full-body scale.\n\nKeep each smile soft with both lips touching. No teeth, even if the sample shows them. Keep the exact pose, proportions, framing and placement of the style illustration. Return only the illustrated figure or pair on a transparent PNG of the same aspect ratio. No scene background, words, framing, contact sheet or additional figures.",
        "diy": "Repaint the full-length ring exchange in the Style sample. Put the Bride likeness on the RIGHT and the Groom likeness on the LEFT. If separate, the images are the sample, bride, then groom.\n\nMatch the warm, softly sculpted 3D Tamil engagement figures in this particular illustration. Rebuild each face in that medium with the person’s own features, hairline, age, complexion and undertone. Keep skin colour consistent from face to hands. Light the face with a soft golden key, warm rim light and lifted shadows for a luminous glow. Keep the silk weave and intricate gold embroidery crisp.\n\nBride in a rose-pink Kanchipuram silk saree with woven gold lotus borders and a deep magenta embroidered blouse. Preserve her gold necklace, jhumkas, bangles, hair ornament, jasmine and henna. Add luminous bridal makeup with softly defined kohl eyes, delicate gold shimmer on the lids, rose blush, a subtle cheekbone highlight and satin rose lips. Groom in an ivory brocade sherwani with a stand collar and gold buttons, ivory trousers and a peach-gold silk angavastram over his left shoulder. Give the groom a polished wedding look with well-groomed hair and beard, a subtle even satin finish and warm, natural highlights on his cheeks.\n\nFull-length couple, taller groom on screen left leaning down to screen right, bride on screen right looking up to screen left. Their eyes meet. Keep his hands placing the ring on her extended hand, their fingers touching below chest height. Preserve her complete saree hem and both pairs of feet.\n\nKeep the bride’s tiny round deep-red kumkum bindi in the same position and proportion as her reference photo, centered just above the brows. Match its diameter relative to her face, about 2.5 percent of her face width. Keep it flat, plain and separate from the gold hair ornament. The groom has no forehead mark.\n\nKeep the golden light tracing the groom’s left sleeve and the pleats by the bride’s feet. Make the gaze between them tender. Preserve the small ring and the two hands meeting at the centre. Show the bride’s red dot at the correct full-body scale.\n\nKeep each smile soft with both lips touching. No teeth, even if the sample shows them. Keep the exact pose, proportions, framing and placement of the style illustration. Return only the illustrated figure or pair on a transparent PNG of the same aspect ratio. No scene background, words, framing, contact sheet or additional figures."
      },
      "reference": "/assets/video-scenes/engagement-v1/assets/ref-venue.webp"
    },
    {
      "slot": "closingCouple",
      "label": "Closing embrace",
      "scene": "closing",
      "people": [
        "bride",
        "groom"
      ],
      "wardrobe": "Bride in a rose-pink Kanchipuram silk saree with woven gold lotus borders and a deep magenta embroidered blouse. Preserve her gold necklace, jhumkas, bangles, hair ornament, jasmine and henna. Add luminous bridal makeup with softly defined kohl eyes, delicate gold shimmer on the lids, rose blush, a subtle cheekbone highlight and satin rose lips. Groom in an ivory brocade sherwani with a stand collar and gold buttons, ivory trousers and a peach-gold silk angavastram over his left shoulder. Give the groom a polished wedding look with well-groomed hair and beard, a subtle even satin finish and warm, natural highlights on his cheeks.",
      "direction": "In the waist-up closing embrace the groom is on screen left with his head bowed toward the bride on screen right. Their foreheads touch and both pairs of eyes are closed. Keep the groom’s lips gently sealed in a soft smile, with no teeth visible. Her ring hand rests against his chest and his arm wraps around her waist. Keep their shoulder overlap and the jasmine flowers at the back of her hair.",
      "faceDetail": [
        0.1,
        0.02,
        0.72,
        0.41
      ],
      "authoredLayer": {
        "file": "embrace.png",
        "rect": [
          0,
          0,
          1024,
          1536
        ]
      },
      "alignment": "reference",
      "mode": "cutout",
      "prompts": {
        "oneclick": "Repaint the intimate closing embrace in Picture 1. Picture 2 is the bride on the RIGHT, Picture 3 is the groom on the LEFT. Each identity sheet shows one person from two angles.\n\nMatch the warm, softly sculpted 3D Tamil engagement figures in this particular illustration. Rebuild each face in that medium with the person’s own features, hairline, age, complexion and undertone. Keep skin colour consistent from face to hands. Light the face with a soft golden key, warm rim light and lifted shadows for a luminous glow. Keep the silk weave and intricate gold embroidery crisp.\n\nBride in a rose-pink Kanchipuram silk saree with woven gold lotus borders and a deep magenta embroidered blouse. Preserve her gold necklace, jhumkas, bangles, hair ornament, jasmine and henna. Add luminous bridal makeup with softly defined kohl eyes, delicate gold shimmer on the lids, rose blush, a subtle cheekbone highlight and satin rose lips. Groom in an ivory brocade sherwani with a stand collar and gold buttons, ivory trousers and a peach-gold silk angavastram over his left shoulder. Give the groom a polished wedding look with well-groomed hair and beard, a subtle even satin finish and warm, natural highlights on his cheeks.\n\nIn the waist-up closing embrace the groom is on screen left with his head bowed toward the bride on screen right. Their foreheads touch and both pairs of eyes are closed. Keep the groom’s lips gently sealed in a soft smile, with no teeth visible. Her ring hand rests against his chest and his arm wraps around her waist. Keep their shoulder overlap and the jasmine flowers at the back of her hair.\n\nKeep the bride’s tiny round deep-red kumkum bindi in the same position and proportion as her reference photo, centered just above the brows. Match its diameter relative to her face, about 2.5 percent of her face width. Keep it flat, plain and separate from the gold hair ornament. The groom has no forehead mark.\n\nFollow the exact close crop, profiles, closed eyelids and the arc of the groom’s arm. Keep the tiny bindi visible on the bride’s turned forehead at its natural angle. Bring out a warm rosy sheen across her cheek and a soft highlight along his cheekbone. Preserve his beard shape. His lips must be completely closed beneath his moustache.\n\nKeep each smile soft with both lips touching. No teeth, even if the sample shows them. Keep the exact pose, proportions, framing and placement of the style illustration. Return only the illustrated figure or pair on a transparent PNG of the same aspect ratio. No scene background, words, framing, contact sheet or additional figures.",
        "diy": "Edit the closing embrace in the Style sample. Use the Bride likeness on the RIGHT and the Groom likeness on the LEFT. If separate, the images are the sample, bride, then groom.\n\nMatch the warm, softly sculpted 3D Tamil engagement figures in this particular illustration. Rebuild each face in that medium with the person’s own features, hairline, age, complexion and undertone. Keep skin colour consistent from face to hands. Light the face with a soft golden key, warm rim light and lifted shadows for a luminous glow. Keep the silk weave and intricate gold embroidery crisp.\n\nBride in a rose-pink Kanchipuram silk saree with woven gold lotus borders and a deep magenta embroidered blouse. Preserve her gold necklace, jhumkas, bangles, hair ornament, jasmine and henna. Add luminous bridal makeup with softly defined kohl eyes, delicate gold shimmer on the lids, rose blush, a subtle cheekbone highlight and satin rose lips. Groom in an ivory brocade sherwani with a stand collar and gold buttons, ivory trousers and a peach-gold silk angavastram over his left shoulder. Give the groom a polished wedding look with well-groomed hair and beard, a subtle even satin finish and warm, natural highlights on his cheeks.\n\nIn the waist-up closing embrace the groom is on screen left with his head bowed toward the bride on screen right. Their foreheads touch and both pairs of eyes are closed. Keep the groom’s lips gently sealed in a soft smile, with no teeth visible. Her ring hand rests against his chest and his arm wraps around her waist. Keep their shoulder overlap and the jasmine flowers at the back of her hair.\n\nKeep the bride’s tiny round deep-red kumkum bindi in the same position and proportion as her reference photo, centered just above the brows. Match its diameter relative to her face, about 2.5 percent of her face width. Keep it flat, plain and separate from the gold hair ornament. The groom has no forehead mark.\n\nFollow the exact close crop, profiles, closed eyelids and the arc of the groom’s arm. Keep the tiny bindi visible on the bride’s turned forehead at its natural angle. Bring out a warm rosy sheen across her cheek and a soft highlight along his cheekbone. Preserve his beard shape. His lips must be completely closed beneath his moustache.\n\nKeep each smile soft with both lips touching. No teeth, even if the sample shows them. Keep the exact pose, proportions, framing and placement of the style illustration. Return only the illustrated figure or pair on a transparent PNG of the same aspect ratio. No scene background, words, framing, contact sheet or additional figures."
      },
      "reference": "/assets/video-scenes/engagement-v1/assets/ref-closing.webp"
    }
  ],
  "duration": 29.666666666666668,
  "kind": "page",
  "initialRenderProgressMarker": 5,
  "scenePlayer": {
    "workerSnapshotEnv": "VIDEO_ENGAGEMENT_PHOTOS_SNAPSHOT_ID",
    "exportProfile": "authored-webgl-v1",
    "frame": "/assets/video-scenes/engagement-v1/frame.html",
    "output": {
      "width": 1080,
      "height": 1920,
      "fps": 30,
      "frames": 890,
      "duration": 29.666666666666668
    }
  }
};
