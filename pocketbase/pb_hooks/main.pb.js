/// <reference path="../pb_data/types.d.ts" />

// Bootstrap hook: create collections if they don't exist
onBootstrap((e) => {
  e.next();

  const autodateCreated = { name: "created", type: "autodate", onCreate: true,  onUpdate: false, system: true };
  const autodateUpdated = { name: "updated", type: "autodate", onCreate: true,  onUpdate: true,  system: true };

  // ── contests ────────────────────────────────────────────────
  let contestsExists = false;
  try {
    $app.findCollectionByNameOrId("contests");
    contestsExists = true;
  } catch (_) {}

  if (!contestsExists) {
    const contests = new Collection({
      name: "contests",
      type: "base",
      fields: [
        { name: "title",       type: "text", required: true  },
        { name: "description", type: "text", required: false },
        { name: "is_active",   type: "bool", required: false },
        autodateCreated,
        autodateUpdated,
      ],
      listRule:   "",
      viewRule:   "",
      createRule: '@request.auth.id != "" && @request.auth.collectionName = "_superusers"',
      updateRule: '@request.auth.id != "" && @request.auth.collectionName = "_superusers"',
      deleteRule: '@request.auth.id != "" && @request.auth.collectionName = "_superusers"',
    });
    $app.save(contests);
    console.log("[kmi] contests collection created");
  }

  // ── images ───────────────────────────────────────────────────
  let imagesExists = false;
  try {
    $app.findCollectionByNameOrId("images");
    imagesExists = true;
  } catch (_) {}

  if (!imagesExists) {
    const contestsCol = $app.findCollectionByNameOrId("contests");
    const images = new Collection({
      name: "images",
      type: "base",
      fields: [
        {
          name:          "contest_id",
          type:          "relation",
          required:      true,
          collectionId:  contestsCol.id,
          cascadeDelete: false,
          maxSelect:     1,
        },
        {
          name:      "file",
          type:      "file",
          required:  true,
          maxSelect: 1,
          maxSize:   10485760,
          mimeTypes: ["image/jpeg", "image/png", "image/webp"],
        },
        { name: "description",       type: "text",   required: true  },
        { name: "prompt",            type: "text",   required: false },
        {
          name:      "status",
          type:      "select",
          required:  false,
          maxSelect: 1,
          values:    ["pending", "approved", "rejected"],
        },
        { name: "uploader_initials", type: "text",   required: false },
        { name: "ip_hash",           type: "text",   required: false },
        autodateCreated,
        autodateUpdated,
      ],
      listRule:   "",
      viewRule:   "",
      createRule: "",
      updateRule: "",
      deleteRule: "",
    });
    $app.save(images);
    console.log("[kmi] images collection created");
  }

  // ── votes ────────────────────────────────────────────────────
  let votesExists = false;
  try {
    $app.findCollectionByNameOrId("votes");
    votesExists = true;
  } catch (_) {}

  if (!votesExists) {
    const imagesCol = $app.findCollectionByNameOrId("images");
    const votes = new Collection({
      name: "votes",
      type: "base",
      fields: [
        {
          name:          "image_id",
          type:          "relation",
          required:      true,
          collectionId:  imagesCol.id,
          cascadeDelete: true,
          maxSelect:     1,
        },
        { name: "initials", type: "text", required: true },
        { name: "ip_hash",  type: "text", required: true },
        autodateCreated,
        autodateUpdated,
      ],
      listRule:   "",
      viewRule:   "",
      createRule: "",
      updateRule: null,
      deleteRule: "",
    });
    $app.save(votes);

    $app.db()
      .newQuery(`CREATE UNIQUE INDEX IF NOT EXISTS idx_votes_image_ip ON votes (image_id, ip_hash)`)
      .execute();

    console.log("[kmi] votes collection created with unique index");
  }
});

// ── beforeCreate on votes: prevent duplicate votes ───────────
onRecordCreateRequest((e) => {
  const imageId = e.record.get("image_id");
  const ipHash  = e.record.get("ip_hash");

  if (!imageId || !ipHash) {
    throw new BadRequestError("image_id and ip_hash are required");
  }

  const rows = arrayOf(new DynamicModel({ id: "" }));
  $app.db()
    .newQuery(`SELECT id FROM votes WHERE image_id = {:imageId} AND ip_hash = {:ipHash} LIMIT 1`)
    .bind({ imageId, ipHash })
    .all(rows);

  if (rows.length > 0) {
    throw new BadRequestError("이미 이 이미지에 투표하셨습니다.");
  }

  e.next();
}, "votes");

// ── beforeCreate on images: default status to approved ────────
onRecordCreateRequest((e) => {
  if (!e.record.get("status")) {
    e.record.set("status", "approved");
  }
  e.next();
}, "images");
