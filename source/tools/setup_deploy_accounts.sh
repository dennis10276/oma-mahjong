#!/usr/bin/env bash
# One-time setup (the owner, in Google Cloud Shell) so the workflow "Deploy" (tools/deploy.yml) can publish the database
# rules and deploy the functions by itself, keyless, like the website. Safe to run again: it only adds what is missing.
#   - github-rules@     Firebase Realtime Database Admin: publishes rules.json (nothing else).
#   - github-functions@ the roles a Cloud Functions (2nd gen) deploy needs: web functions, Pub/Sub triggers, the
#                       schedule, secrets (read only), the build images; and "act as" the functions' own account.
#   Both may be used only by GitHub runs of dennis10276/oma-mahjong: the same Workload Identity member that
#   github-website@ (the website deploy) already trusts is copied, so the trust is exactly the website's.
# Why: until 19 Dec 2026 the functions deploy from GitHub failed with "Failed to authenticate": github-functions@ had
# never been created (Google answered 404 when GitHub asked to act as it).
set -euo pipefail
P=oma-mahjong
N=397009585733
SUF="@$P.iam.gserviceaccount.com"
q() { "$@" >/dev/null; }

MEMBER=$(gcloud iam service-accounts get-iam-policy "github-website$SUF" --project "$P" --format=json |
  python3 -c 'import json,sys; print(next(m for b in json.load(sys.stdin).get("bindings",[]) if b["role"]=="roles/iam.workloadIdentityUser" for m in b["members"]))')
echo "GitHub identity (copied from the website deploy): $MEMBER"

for SA in github-rules github-functions; do
  if gcloud iam service-accounts describe "$SA$SUF" --project "$P" >/dev/null 2>&1; then echo "exists: $SA"
  else
    gcloud iam service-accounts create "$SA" --project "$P" --display-name "GitHub $SA (keyless)"
    sleep 15   # a new account takes a moment before roles can be given to it
  fi
  q gcloud iam service-accounts add-iam-policy-binding "$SA$SUF" --project "$P" --role roles/iam.workloadIdentityUser --member "$MEMBER" --condition=None
  echo "ok: GitHub may act as $SA"
done

q gcloud projects add-iam-policy-binding "$P" --member "serviceAccount:github-rules$SUF" --role roles/firebasedatabase.admin --condition=None
echo "ok: github-rules -> firebasedatabase.admin"

for R in cloudfunctions.admin run.admin eventarc.admin cloudscheduler.admin artifactregistry.admin pubsub.editor \
         secretmanager.viewer serviceusage.serviceUsageConsumer firebase.viewer firebaseextensions.viewer iam.securityReviewer; do
  q gcloud projects add-iam-policy-binding "$P" --member "serviceAccount:github-functions$SUF" --role "roles/$R" --condition=None
  echo "ok: github-functions -> $R"
done

# the functions run as omajong-pass@; the build and the triggers use the default compute account; firebase-tools also
# insists on the App Engine default account (19 Dec check: "must have iam.serviceAccounts.ActAs on oma-mahjong@appspot")
for RUN in "omajong-pass$SUF" "$N-compute@developer.gserviceaccount.com" "$P@appspot.gserviceaccount.com"; do
  if gcloud iam service-accounts describe "$RUN" --project "$P" >/dev/null 2>&1; then
    q gcloud iam service-accounts add-iam-policy-binding "$RUN" --project "$P" --role roles/iam.serviceAccountUser --member "serviceAccount:github-functions$SUF" --condition=None
    echo "ok: github-functions may act as $RUN"
  else echo "skipped (does not exist): $RUN"; fi
done
echo "DONE"
