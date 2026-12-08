#!/bin/bash
# Creates the CW Studios video server on Oracle Always Free (Ampere A1, 4 CPU / 24 GB, 150 GB disk).
# Run in Oracle Cloud Shell. Safe to run again: it reuses what already exists. Retries while capacity is full.
set -u
C="${OCI_TENANCY:?no tenancy}"; NAME=cw-video
q(){ oci "$@" 2>/dev/null; }
echo "== network"
VCN=$(q network vcn list -c $C --display-name cw-vcn --query 'data[0].id' --raw-output)
if [ -z "$VCN" ] || [ "$VCN" = null ]; then
  VCN=$(oci network vcn create -c $C --display-name cw-vcn --cidr-block 10.0.0.0/16 --dns-label cwvcn --wait-for-state AVAILABLE --query data.id --raw-output)
fi
IGW=$(q network internet-gateway list -c $C --vcn-id $VCN --query 'data[0].id' --raw-output)
if [ -z "$IGW" ] || [ "$IGW" = null ]; then
  IGW=$(oci network internet-gateway create -c $C --vcn-id $VCN --is-enabled true --display-name cw-igw --wait-for-state AVAILABLE --query data.id --raw-output)
fi
RT=$(oci network vcn get --vcn-id $VCN --query 'data."default-route-table-id"' --raw-output)
oci network route-table update --rt-id $RT --force --route-rules "[{\"destination\":\"0.0.0.0/0\",\"destinationType\":\"CIDR_BLOCK\",\"networkEntityId\":\"$IGW\"}]" >/dev/null
SL=$(oci network vcn get --vcn-id $VCN --query 'data."default-security-list-id"' --raw-output)
R='[{"protocol":"6","source":"0.0.0.0/0","tcpOptions":{"destinationPortRange":{"min":22,"max":22}}},{"protocol":"6","source":"0.0.0.0/0","tcpOptions":{"destinationPortRange":{"min":80,"max":80}}},{"protocol":"6","source":"0.0.0.0/0","tcpOptions":{"destinationPortRange":{"min":443,"max":443}}},{"protocol":"6","source":"0.0.0.0/0","tcpOptions":{"destinationPortRange":{"min":1935,"max":1935}}},{"protocol":"1","source":"0.0.0.0/0","icmpOptions":{"type":3,"code":4}}]'
oci network security-list update --security-list-id $SL --force --ingress-security-rules "$R" --egress-security-rules '[{"protocol":"all","destination":"0.0.0.0/0"}]' >/dev/null
SUB=$(q network subnet list -c $C --vcn-id $VCN --query 'data[0].id' --raw-output)
if [ -z "$SUB" ] || [ "$SUB" = null ]; then
  SUB=$(oci network subnet create -c $C --vcn-id $VCN --cidr-block 10.0.0.0/24 --display-name cw-subnet --dns-label cwsub --wait-for-state AVAILABLE --query data.id --raw-output)
fi
echo "== key"
[ -f ~/.ssh/cw_server ] || ssh-keygen -t rsa -b 4096 -N "" -f ~/.ssh/cw_server -q
echo "== image"
IMG=$(oci compute image list -c $C --operating-system "Canonical Ubuntu" --operating-system-version "22.04" --shape VM.Standard.A1.Flex --sort-by TIMECREATED --sort-order DESC --query 'data[0].id' --raw-output)
echo "image $IMG"
EX=$(q compute instance list -c $C --display-name $NAME --lifecycle-state RUNNING --query 'data[0].id' --raw-output)
if [ -n "$EX" ] && [ "$EX" != null ]; then echo "server already exists"; else
ADS=$(oci iam availability-domain list -c $C --query 'data[].name' --raw-output | tr -d '[]", ' | grep -v '^$')
try=0
while :; do
  try=$((try+1))
  for AD in $ADS; do for SZ in 4:24 2:12 1:6; do
    OUT=$(oci compute instance launch -c $C --availability-domain "$AD" --display-name $NAME --shape VM.Standard.A1.Flex \
      --shape-config "{\"ocpus\":${SZ%:*},\"memoryInGBs\":${SZ#*:}}" --image-id $IMG --subnet-id $SUB --assign-public-ip true \
      --boot-volume-size-in-gbs 150 --ssh-authorized-keys-file ~/.ssh/cw_server.pub --wait-for-state RUNNING 2>&1)
    if echo "$OUT" | grep -q '"lifecycle-state": "RUNNING"'; then echo "CREATED on try $try with $SZ (CPUs:GB)"; break 3; fi
    echo "$(date +%H:%M) try $try $SZ: $(echo "$OUT" | grep -o '"message": "[^"]*"' | head -1) $(echo "$OUT" | grep -iE "error|capacity" | head -2)"
  done; done
  sleep 60
done
fi
ID=$(oci compute instance list -c $C --display-name $NAME --lifecycle-state RUNNING --query 'data[0].id' --raw-output)
IP=$(oci compute instance list-vnics --instance-id $ID --query 'data[0]."public-ip"' --raw-output)
echo "$IP" > ~/cw_ip
echo "SERVER READY: $IP"
