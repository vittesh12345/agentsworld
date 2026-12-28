#!/usr/bin/env bash
# Puts The First Society on Google Cloud's free machine. Run it in Google Cloud Shell. Run it again to update.
set -euo pipefail
VM=first-society; ZONE=${ZONE:-us-central1-a}; HERE=$(cd "$(dirname "$0")" && pwd)
case "$ZONE" in us-central1-*|us-west1-*|us-east1-*) ;; *) echo 'The free machine only exists in us-central1, us-west1 and us-east1.'; exit 1;; esac
PROJECT=${PROJECT:-$(gcloud config get-value project 2>/dev/null || true)}
[ -n "$PROJECT" ] && [ "$PROJECT" != '(unset)' ] || { echo 'Choose a project at the top of the Google Cloud page first, then open Cloud Shell again.'; exit 1; }
G=(gcloud --quiet --project "$PROJECT"); echo "Using the project $PROJECT."

echo; echo 'Paste your Claude key and press Enter. It stays invisible. Press Enter alone to play without Claude, or to keep the key already there.'
IFS= read -rs KEY; echo; KEY=${KEY//[[:space:]]/}
case "$KEY" in ''|sk-ant-*) ;; *) echo 'That does not look like a Claude key. They begin with sk-ant-.'; exit 1;; esac

echo 'Turning on Compute Engine (the first time takes a minute)...'
"${G[@]}" services enable compute.googleapis.com
if ! "${G[@]}" compute firewall-rules describe "$VM-web" >/dev/null 2>&1; then "${G[@]}" compute firewall-rules create "$VM-web" --allow=tcp:80,tcp:443 --target-tags="$VM" --description='The First Society: web page' >/dev/null; fi
if ! "${G[@]}" compute instances describe "$VM" --zone="$ZONE" >/dev/null 2>&1; then
  echo 'Making the machine...'
  "${G[@]}" compute instances create "$VM" --zone="$ZONE" --machine-type=e2-micro --image-family=debian-12 --image-project=debian-cloud --boot-disk-size=30GB --boot-disk-type=pd-standard --network-tier=STANDARD --tags="$VM" --no-service-account --no-scopes >/dev/null
fi
[ "$("${G[@]}" compute instances describe "$VM" --zone="$ZONE" --format='value(status)')" = RUNNING ] || "${G[@]}" compute instances start "$VM" --zone="$ZONE" >/dev/null

echo 'Waiting for it to wake up...'
for i in $(seq 20); do if "${G[@]}" compute scp "$HERE/setup.sh" "$VM:first-society-setup.sh" --zone="$ZONE" >/dev/null 2>&1; then break; fi; [ "$i" -lt 20 ] || { echo 'Could not reach the machine. Wait two minutes and run this again.'; exit 1; }; sleep 8; done
# The key travels inside the encrypted connection, never on a command line.
printf '%s\n\n' "$KEY" | "${G[@]}" compute ssh "$VM" --zone="$ZONE" --command='sudo bash first-society-setup.sh'
echo 'The secure address can take a minute to start working. Save the password somewhere safe.'
