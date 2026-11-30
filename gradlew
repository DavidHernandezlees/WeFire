#!/bin/sh
app_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd) || exit 1
java_cmd="${JAVA_HOME:+$JAVA_HOME/bin/}java"
exec "$java_cmd" -classpath "$app_dir/gradle/wrapper/gradle-wrapper.jar" org.gradle.wrapper.GradleWrapperMain "$@"
